from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database, serialize_doc, to_object_id
from app.middleware.auth import get_current_user, utcnow, verify_trip_ownership
from app.schemas.destination import DestinationCreate, DestinationResponse, DestinationUpdate

router = APIRouter(tags=["Destinations"])


@router.get("/api/trips/{trip_id}/destinations", response_model=List[DestinationResponse])
async def list_destinations(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    await verify_trip_ownership(db, trip_id, current_user["id"])
    docs = await db.destinations.find({"trip_id": trip_id}).sort("created_at", 1).to_list(length=500)
    return [DestinationResponse(**serialize_doc(d)) for d in docs]


@router.post(
    "/api/trips/{trip_id}/destinations",
    response_model=DestinationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def add_destination(
    trip_id: str,
    payload: DestinationCreate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    await verify_trip_ownership(db, trip_id, current_user["id"])
    now = utcnow()
    doc = {
        "trip_id": trip_id,
        "user_id": current_user["id"],
        "name": payload.name.strip(),
        "address": payload.address.strip(),
        "latitude": float(payload.latitude),
        "longitude": float(payload.longitude),
        "category": payload.category.strip().lower() or "attraction",
        "rating": payload.rating,
        "user_rating": payload.user_rating,
        "notes": payload.notes.strip(),
        "estimated_expense": float(payload.estimated_expense),
        "photo_url": payload.photo_url.strip(),
        "external_place_id": payload.external_place_id,
        "source": payload.source,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.destinations.insert_one(doc)
    created = await db.destinations.find_one({"_id": res.inserted_id})
    return DestinationResponse(**serialize_doc(created))


@router.put("/api/destinations/{destination_id}", response_model=DestinationResponse)
async def update_destination(
    destination_id: str,
    payload: DestinationUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    dest_oid = to_object_id(destination_id, "destination_id")
    existing = await db.destinations.find_one({"_id": dest_oid})
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found")
    if str(existing.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to edit this destination")

    updates = payload.model_dump(exclude_unset=True)
    if "category" in updates and updates["category"]:
        updates["category"] = updates["category"].strip().lower()
    if updates:
        updates["updated_at"] = utcnow()
        await db.destinations.update_one({"_id": dest_oid}, {"$set": updates})

    refreshed = await db.destinations.find_one({"_id": dest_oid})
    return DestinationResponse(**serialize_doc(refreshed))


@router.delete("/api/destinations/{destination_id}", status_code=status.HTTP_200_OK)
async def delete_destination(
    destination_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    dest_oid = to_object_id(destination_id, "destination_id")
    existing = await db.destinations.find_one({"_id": dest_oid})
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found")
    if str(existing.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this destination")

    await db.destinations.delete_one({"_id": dest_oid})
    await db.activities.update_many(
        {"destination_id": destination_id, "user_id": current_user["id"]},
        {"$set": {"destination_id": None}},
    )
    return {"deleted": True, "destination_id": destination_id}
