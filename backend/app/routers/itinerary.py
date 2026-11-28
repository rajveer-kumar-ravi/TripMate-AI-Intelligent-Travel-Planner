from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database, serialize_doc, to_object_id
from app.middleware.auth import get_current_user, utcnow, verify_trip_ownership
from app.schemas.itinerary import (
    ActivityCreate,
    ActivityReorderRequest,
    ActivityResponse,
    ActivityUpdate,
    ItineraryDayCreate,
    ItineraryDayResponse,
    ItineraryDayUpdate,
    ItineraryResponse,
)

router = APIRouter(tags=["Itinerary"])


async def _build_itinerary_response(db: AsyncIOMotorDatabase, trip_id: str) -> ItineraryResponse:
    days = await db.itinerary_days.find({"trip_id": trip_id}).sort("day_number", 1).to_list(length=365)
    activities = await db.activities.find({"trip_id": trip_id}).sort([("order", 1), ("start_time", 1)]).to_list(length=3000)

    acts_by_day: Dict[str, List[ActivityResponse]] = {}
    for act in activities:
        act_s = serialize_doc(act)
        acts_by_day.setdefault(act_s["day_id"], []).append(ActivityResponse(**act_s))

    day_responses: List[ItineraryDayResponse] = []
    for day in days:
        day_s = serialize_doc(day)
        day_acts = acts_by_day.get(day_s["id"], [])
        # Sort chronologically by start_time, breaking ties by explicit order
        day_acts.sort(key=lambda a: (a.start_time, a.order))
        day_est = round(sum(a.estimated_cost for a in day_acts), 2)
        day_act = round(sum(a.actual_cost for a in day_acts), 2)
        day_responses.append(
            ItineraryDayResponse(
                **day_s,
                activities=day_acts,
                day_estimated_cost=day_est,
                day_actual_cost=day_act,
            )
        )

    return ItineraryResponse(trip_id=trip_id, days=day_responses)


@router.get("/api/trips/{trip_id}/itinerary", response_model=ItineraryResponse)
async def get_trip_itinerary(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    await verify_trip_ownership(db, trip_id, current_user["id"])
    return await _build_itinerary_response(db, trip_id)


@router.post(
    "/api/trips/{trip_id}/days",
    response_model=ItineraryDayResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_itinerary_day(
    trip_id: str,
    payload: ItineraryDayCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    await verify_trip_ownership(db, trip_id, current_user["id"])
    existing_days = await db.itinerary_days.find({"trip_id": trip_id}).sort("day_number", -1).to_list(length=1)
    next_number = payload.day_number or ((existing_days[0]["day_number"] + 1) if existing_days else 1)

    now = utcnow()
    day_doc = {
        "trip_id": trip_id,
        "user_id": current_user["id"],
        "day_number": next_number,
        "date": payload.date,
        "title": payload.title.strip() or f"Day {next_number}",
        "notes": payload.notes.strip(),
        "created_at": now,
        "updated_at": now,
    }
    res = await db.itinerary_days.insert_one(day_doc)
    created = await db.itinerary_days.find_one({"_id": res.inserted_id})
    return ItineraryDayResponse(**serialize_doc(created), activities=[], day_estimated_cost=0.0, day_actual_cost=0.0)


@router.put("/api/days/{day_id}", response_model=ItineraryDayResponse)
async def update_itinerary_day(
    day_id: str,
    payload: ItineraryDayUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    day_oid = to_object_id(day_id, "day_id")
    existing = await db.itinerary_days.find_one({"_id": day_oid})
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerary day not found")
    if str(existing.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to update this day")

    updates = payload.model_dump(exclude_unset=True)
    if updates:
        updates["updated_at"] = utcnow()
        await db.itinerary_days.update_one({"_id": day_oid}, {"$set": updates})

    refreshed = await db.itinerary_days.find_one({"_id": day_oid})
    acts = await db.activities.find({"day_id": day_id}).sort([("start_time", 1), ("order", 1)]).to_list(length=200)
    act_models = [ActivityResponse(**serialize_doc(a)) for a in acts]
    return ItineraryDayResponse(
        **serialize_doc(refreshed),
        activities=act_models,
        day_estimated_cost=round(sum(a.estimated_cost for a in act_models), 2),
        day_actual_cost=round(sum(a.actual_cost for a in act_models), 2),
    )


@router.delete("/api/days/{day_id}", status_code=status.HTTP_200_OK)
async def delete_itinerary_day(
    day_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    day_oid = to_object_id(day_id, "day_id")
    existing = await db.itinerary_days.find_one({"_id": day_oid})
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerary day not found")
    if str(existing.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this day")

    await db.activities.delete_many({"day_id": day_id, "user_id": current_user["id"]})
    await db.itinerary_days.delete_one({"_id": day_oid})
    return {"deleted": True, "day_id": day_id}


@router.post(
    "/api/days/{day_id}/activities",
    response_model=ActivityResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_activity(
    day_id: str,
    payload: ActivityCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    day_oid = to_object_id(day_id, "day_id")
    day_doc = await db.itinerary_days.find_one({"_id": day_oid})
    if not day_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerary day not found")
    if str(day_doc.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to add activity here")

    trip = await verify_trip_ownership(db, str(day_doc["trip_id"]), current_user["id"])

    dest_name = payload.destination_name.strip()
    if payload.destination_id and not dest_name:
        dest_doc = await db.destinations.find_one({"_id": to_object_id(payload.destination_id, "destination_id")})
        if dest_doc:
            dest_name = dest_doc.get("name", "")

    existing_count = await db.activities.count_documents({"day_id": day_id})
    now = utcnow()
    act_doc = {
        "trip_id": str(day_doc["trip_id"]),
        "day_id": day_id,
        "user_id": current_user["id"],
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "start_time": payload.start_time,
        "end_time": payload.end_time,
        "destination_id": payload.destination_id,
        "destination_name": dest_name,
        "estimated_cost": float(payload.estimated_cost),
        "actual_cost": float(payload.actual_cost),
        "expense_category": payload.expense_category.strip().lower() or "activities",
        "currency": (payload.currency or trip.get("currency") or "USD").upper(),
        "notes": payload.notes.strip(),
        "order": payload.order if payload.order is not None else existing_count,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.activities.insert_one(act_doc)
    created = await db.activities.find_one({"_id": res.inserted_id})
    return ActivityResponse(**serialize_doc(created))


@router.put("/api/activities/{activity_id}", response_model=ActivityResponse)
async def update_activity(
    activity_id: str,
    payload: ActivityUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    act_oid = to_object_id(activity_id, "activity_id")
    existing = await db.activities.find_one({"_id": act_oid})
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Activity not found")
    if str(existing.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to update this activity")

    updates = payload.model_dump(exclude_unset=True)
    if "day_id" in updates and updates["day_id"]:
        target_day = await db.itinerary_days.find_one({"_id": to_object_id(updates["day_id"], "day_id")})
        if not target_day or str(target_day.get("trip_id")) != str(existing.get("trip_id")):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Target day does not belong to this trip")
    if "expense_category" in updates and updates["expense_category"]:
        updates["expense_category"] = updates["expense_category"].strip().lower()
    if "currency" in updates and updates["currency"]:
        updates["currency"] = updates["currency"].upper()
    if updates.get("destination_id") and not updates.get("destination_name"):
        dest_doc = await db.destinations.find_one({"_id": to_object_id(updates["destination_id"], "destination_id")})
        if dest_doc:
            updates["destination_name"] = dest_doc.get("name", "")

    if updates:
        updates["updated_at"] = utcnow()
        await db.activities.update_one({"_id": act_oid}, {"$set": updates})

    refreshed = await db.activities.find_one({"_id": act_oid})
    return ActivityResponse(**serialize_doc(refreshed))


@router.put("/api/days/{day_id}/reorder", response_model=List[ActivityResponse])
async def reorder_day_activities(
    day_id: str,
    payload: ActivityReorderRequest,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    day_oid = to_object_id(day_id, "day_id")
    day_doc = await db.itinerary_days.find_one({"_id": day_oid})
    if not day_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerary day not found")
    if str(day_doc.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    now = utcnow()
    for idx, act_id in enumerate(payload.activity_ids):
        await db.activities.update_one(
            {"_id": to_object_id(act_id, "activity_id"), "day_id": day_id, "user_id": current_user["id"]},
            {"$set": {"order": idx, "updated_at": now}},
        )

    acts = await db.activities.find({"day_id": day_id}).sort("order", 1).to_list(length=200)
    return [ActivityResponse(**serialize_doc(a)) for a in acts]


@router.delete("/api/activities/{activity_id}", status_code=status.HTTP_200_OK)
async def delete_activity(
    activity_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    act_oid = to_object_id(activity_id, "activity_id")
    existing = await db.activities.find_one({"_id": act_oid})
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Activity not found")
    if str(existing.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this activity")

    await db.activities.delete_one({"_id": act_oid})
    return {"deleted": True, "activity_id": activity_id}
