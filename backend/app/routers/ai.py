from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database, serialize_doc, to_object_id
from app.middleware.auth import get_current_user, utcnow, verify_trip_ownership
from app.schemas.ai import (
    ApplyOptimizedItineraryRequest,
    ChatMessageResponse,
    ChatRequest,
    ChatSessionResponse,
    OptimizePreviewResponse,
    OptimizeRequest,
)
from app.services.ai_service import generate_chat_response, generate_itinerary_optimization
from app.services.budget_service import get_trip_budget_summary

router = APIRouter(prefix="/api/ai", tags=["AI Assistant & Optimizer"])


async def _load_trip_context(db: AsyncIOMotorDatabase, trip_id: str, user_id: str) -> Dict[str, Any]:
    trip = await verify_trip_ownership(db, trip_id, user_id)
    destinations = await db.destinations.find({"trip_id": trip_id}).to_list(length=200)
    days = await db.itinerary_days.find({"trip_id": trip_id}).sort("day_number", 1).to_list(length=100)
    activities = await db.activities.find({"trip_id": trip_id}).sort([("start_time", 1), ("order", 1)]).to_list(length=500)
    budget_summary = await get_trip_budget_summary(db, trip)

    acts_by_day: Dict[str, List[Dict[str, Any]]] = {}
    for act in activities:
        a_s = serialize_doc(act)
        acts_by_day.setdefault(a_s["day_id"], []).append(a_s)

    days_enriched = []
    for d in days:
        d_s = serialize_doc(d)
        d_s["activities"] = acts_by_day.get(d_s["id"], [])
        days_enriched.append(d_s)

    return {
        "id": trip["id"],
        "name": trip["name"],
        "description": trip.get("description", ""),
        "start_date": trip.get("start_date"),
        "end_date": trip.get("end_date"),
        "budget": trip.get("budget", 0.0),
        "currency": trip.get("currency", "USD"),
        "preferences": trip.get("preferences", []),
        "destinations": [serialize_doc(d) for d in destinations],
        "days": days_enriched,
        "budget_summary": budget_summary.model_dump(),
    }


@router.get("/sessions", response_model=List[ChatSessionResponse])
async def list_chat_sessions(
    trip_id: Optional[str] = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    query: Dict[str, Any] = {"user_id": current_user["id"]}
    if trip_id:
        query["trip_id"] = trip_id
    sessions = await db.chat_sessions.find(query).sort("updated_at", -1).to_list(length=50)
    result: List[ChatSessionResponse] = []
    for s in sessions:
        s_s = serialize_doc(s)
        msgs = await db.chat_messages.find({"session_id": s_s["id"]}).sort("created_at", 1).to_list(length=200)
        result.append(
            ChatSessionResponse(
                **s_s,
                messages=[ChatMessageResponse(**serialize_doc(m)) for m in msgs],
            )
        )
    return result


@router.get("/sessions/{session_id}", response_model=ChatSessionResponse)
async def get_chat_session(
    session_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    sess = await db.chat_sessions.find_one({"_id": to_object_id(session_id, "session_id")})
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")
    if str(sess.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    msgs = await db.chat_messages.find({"session_id": session_id}).sort("created_at", 1).to_list(length=500)
    return ChatSessionResponse(
        **serialize_doc(sess),
        messages=[ChatMessageResponse(**serialize_doc(m)) for m in msgs],
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_200_OK)
async def delete_chat_session(
    session_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    sess_oid = to_object_id(session_id, "session_id")
    sess = await db.chat_sessions.find_one({"_id": sess_oid})
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")
    if str(sess.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    await db.chat_messages.delete_many({"session_id": session_id})
    await db.chat_sessions.delete_one({"_id": sess_oid})
    return {"deleted": True, "session_id": session_id}


@router.post("/chat", response_model=ChatSessionResponse)
async def chat_with_assistant(
    payload: ChatRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    trip_context: Optional[Dict[str, Any]] = None
    if payload.trip_id:
        trip_context = await _load_trip_context(db, payload.trip_id, current_user["id"])

    now = utcnow()
    session_id = payload.session_id

    if session_id:
        sess_doc = await db.chat_sessions.find_one({"_id": to_object_id(session_id, "session_id")})
        if not sess_doc or str(sess_doc.get("user_id")) != current_user["id"]:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")
        if payload.trip_id and sess_doc.get("trip_id") != payload.trip_id:
            await db.chat_sessions.update_one(
                {"_id": sess_doc["_id"]},
                {"$set": {"trip_id": payload.trip_id, "updated_at": now}},
            )
    else:
        title = payload.message.strip()[:60]
        sess_res = await db.chat_sessions.insert_one(
            {
                "user_id": current_user["id"],
                "trip_id": payload.trip_id,
                "title": title,
                "ai_provider": "fallback",
                "created_at": now,
                "updated_at": now,
            }
        )
        session_id = str(sess_res.inserted_id)

    history_docs = await db.chat_messages.find({"session_id": session_id}).sort("created_at", 1).to_list(length=50)
    history = [serialize_doc(m) for m in history_docs]

    # Persist user message
    await db.chat_messages.insert_one(
        {
            "session_id": session_id,
            "user_id": current_user["id"],
            "role": "user",
            "content": payload.message.strip(),
            "suggested_activities": [],
            "suggested_destinations": [],
            "ai_provider": "user",
            "created_at": now,
        }
    )

    ai_result = await generate_chat_response(
        user_message=payload.message.strip(),
        trip_context=trip_context,
        history=history,
    )

    assistant_time = utcnow()
    await db.chat_messages.insert_one(
        {
            "session_id": session_id,
            "user_id": current_user["id"],
            "role": "assistant",
            "content": ai_result["reply"],
            "suggested_activities": ai_result.get("suggested_activities", []),
            "suggested_destinations": ai_result.get("suggested_destinations", []),
            "ai_provider": ai_result.get("ai_provider", "fallback"),
            "created_at": assistant_time,
        }
    )

    await db.chat_sessions.update_one(
        {"_id": to_object_id(session_id, "session_id")},
        {"$set": {"updated_at": assistant_time, "ai_provider": ai_result.get("ai_provider", "fallback")}},
    )

    sess_refreshed = await db.chat_sessions.find_one({"_id": to_object_id(session_id, "session_id")})
    all_msgs = await db.chat_messages.find({"session_id": session_id}).sort("created_at", 1).to_list(length=500)
    return ChatSessionResponse(
        **serialize_doc(sess_refreshed),
        messages=[ChatMessageResponse(**serialize_doc(m)) for m in all_msgs],
    )


@router.post("/optimize-itinerary", response_model=OptimizePreviewResponse)
async def optimize_itinerary_preview(
    payload: OptimizeRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    trip_context = await _load_trip_context(db, payload.trip_id, current_user["id"])
    return await generate_itinerary_optimization(
        trip_context=trip_context,
        preferences_override=payload.preferences_override,
        focus=payload.focus,
    )


@router.post("/optimize-itinerary/apply", status_code=status.HTTP_200_OK)
async def apply_optimized_itinerary(
    payload: ApplyOptimizedItineraryRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    if not payload.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user confirmation (confirmed=true) is required before replacing the itinerary.",
        )

    trip = await verify_trip_ownership(db, payload.trip_id, current_user["id"])
    now = utcnow()
    currency = str(trip.get("currency") or "USD").upper()

    # Clear existing days and activities for this trip only after explicit confirmation
    await db.activities.delete_many({"trip_id": payload.trip_id, "user_id": current_user["id"]})
    await db.itinerary_days.delete_many({"trip_id": payload.trip_id, "user_id": current_user["id"]})

    created_days = 0
    created_activities = 0

    for day_preview in payload.optimized_days:
        day_res = await db.itinerary_days.insert_one(
            {
                "trip_id": payload.trip_id,
                "user_id": current_user["id"],
                "day_number": day_preview.day_number,
                "date": day_preview.date,
                "title": day_preview.title,
                "notes": day_preview.rationale,
                "created_at": now,
                "updated_at": now,
            }
        )
        created_days += 1
        day_id = str(day_res.inserted_id)

        act_docs = []
        for idx, act in enumerate(day_preview.activities):
            act_docs.append(
                {
                    "trip_id": payload.trip_id,
                    "day_id": day_id,
                    "user_id": current_user["id"],
                    "title": act.title,
                    "description": act.description,
                    "start_time": act.start_time,
                    "end_time": act.end_time,
                    "destination_id": act.destination_id,
                    "destination_name": act.destination_name,
                    "estimated_cost": float(act.estimated_cost),
                    "actual_cost": float(act.actual_cost),
                    "expense_category": act.expense_category.lower() or "activities",
                    "currency": currency,
                    "notes": act.notes,
                    "order": idx,
                    "created_at": now,
                    "updated_at": now,
                }
            )
        if act_docs:
            await db.activities.insert_many(act_docs)
            created_activities += len(act_docs)

    return {
        "applied": True,
        "trip_id": payload.trip_id,
        "days_created": created_days,
        "activities_created": created_activities,
    }
