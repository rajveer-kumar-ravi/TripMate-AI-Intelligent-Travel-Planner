from datetime import timedelta
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.database import get_database, to_object_id
from app.middleware.auth import get_current_user, utcnow, verify_trip_ownership
from app.schemas.trip import DashboardSummary, TripCreate, TripResponse, TripUpdate
from app.services.budget_service import enrich_trip_response, get_dashboard_summary
from app.services.demo_service import create_kashmir_demo_trip

router = APIRouter(tags=["Trips"])


@router.get("/api/dashboard", response_model=DashboardSummary)
async def dashboard_overview(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    data = await get_dashboard_summary(db, current_user["id"])
    return DashboardSummary(**data)


@router.get("/api/trips", response_model=List[TripResponse])
async def list_trips(
    search: str = Query(default="", max_length=120),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    query = {"user_id": current_user["id"]}
    if search.strip():
        query["$or"] = [
            {"name": {"$regex": search.strip(), "$options": "i"}},
            {"primary_location": {"$regex": search.strip(), "$options": "i"}},
            {"description": {"$regex": search.strip(), "$options": "i"}},
        ]
    trips = await db.trips.find(query).sort("created_at", -1).to_list(length=200)
    return [TripResponse(**(await enrich_trip_response(db, t))) for t in trips]


@router.post("/api/trips", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
async def create_trip(
    payload: TripCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    now = utcnow()
    trip_doc = {
        "user_id": current_user["id"],
        "name": payload.name.strip(),
        "description": payload.description.strip(),
        "start_date": payload.start_date.isoformat(),
        "end_date": payload.end_date.isoformat(),
        "budget": float(payload.budget),
        "currency": payload.currency.upper(),
        "preferences": payload.preferences,
        "companions": payload.companions,
        "cover_image": payload.cover_image.strip(),
        "primary_location": payload.primary_location.strip(),
        "status": "upcoming",
        "is_demo": False,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.trips.insert_one(trip_doc)
    trip_id = str(res.inserted_id)

    # Auto-create itinerary days spanning start_date..end_date (capped at 30 days on auto-init)
    num_days = min(30, (payload.end_date - payload.start_date).days + 1)
    day_docs = []
    for i in range(num_days):
        day_date = (payload.start_date + timedelta(days=i)).isoformat()
        day_docs.append(
            {
                "trip_id": trip_id,
                "user_id": current_user["id"],
                "day_number": i + 1,
                "date": day_date,
                "title": f"Day {i + 1}",
                "notes": "",
                "created_at": now,
                "updated_at": now,
            }
        )
    if day_docs:
        await db.itinerary_days.insert_many(day_docs)

    created = await db.trips.find_one({"_id": res.inserted_id})
    return TripResponse(**(await enrich_trip_response(db, created)))


@router.post("/api/trips/demo", response_model=TripResponse, status_code=status.HTTP_201_CREATED)
async def generate_demo_trip(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    settings = get_settings()
    demo_trip = await create_kashmir_demo_trip(
        db=db,
        user_id=current_user["id"],
        upload_path=settings.upload_path,
    )
    return TripResponse(**demo_trip)


@router.get("/api/trips/{trip_id}", response_model=TripResponse)
async def get_trip(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    await verify_trip_ownership(db, trip_id, current_user["id"])
    raw = await db.trips.find_one({"_id": to_object_id(trip_id, "trip_id")})
    return TripResponse(**(await enrich_trip_response(db, raw)))


@router.put("/api/trips/{trip_id}", response_model=TripResponse)
async def update_trip(
    trip_id: str,
    payload: TripUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    existing = await verify_trip_ownership(db, trip_id, current_user["id"])
    updates = payload.model_dump(exclude_unset=True)

    new_start = updates.get("start_date")
    new_end = updates.get("end_date")
    start_str = new_start.isoformat() if new_start else existing["start_date"]
    end_str = new_end.isoformat() if new_end else existing["end_date"]
    if end_str < start_str:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_date cannot be earlier than start_date",
        )

    if new_start:
        updates["start_date"] = start_str
    if new_end:
        updates["end_date"] = end_str
    if "currency" in updates and updates["currency"]:
        updates["currency"] = updates["currency"].upper()
    if "name" in updates and updates["name"]:
        updates["name"] = updates["name"].strip()

    if updates:
        updates["updated_at"] = utcnow()
        await db.trips.update_one(
            {"_id": to_object_id(trip_id, "trip_id")},
            {"$set": updates},
        )

    updated = await db.trips.find_one({"_id": to_object_id(trip_id, "trip_id")})
    return TripResponse(**(await enrich_trip_response(db, updated)))


@router.delete("/api/trips/{trip_id}", status_code=status.HTTP_200_OK)
async def delete_trip(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    await verify_trip_ownership(db, trip_id, current_user["id"])
    await db.activities.delete_many({"trip_id": trip_id, "user_id": current_user["id"]})
    await db.itinerary_days.delete_many({"trip_id": trip_id, "user_id": current_user["id"]})
    await db.destinations.delete_many({"trip_id": trip_id, "user_id": current_user["id"]})
    await db.documents.delete_many({"trip_id": trip_id, "user_id": current_user["id"]})
    await db.trips.delete_one({"_id": to_object_id(trip_id, "trip_id")})
    return {"deleted": True, "trip_id": trip_id}
