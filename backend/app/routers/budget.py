from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database
from app.middleware.auth import get_current_user, verify_trip_ownership
from app.schemas.budget import BudgetAnalyticsResponse, BudgetSummary
from app.services.budget_service import (
    get_global_analytics,
    get_trip_budget_analytics,
    get_trip_budget_summary,
)

router = APIRouter(tags=["Budget & Analytics"])


@router.get("/api/trips/{trip_id}/budget", response_model=BudgetSummary)
async def get_trip_budget(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    trip = await verify_trip_ownership(db, trip_id, current_user["id"])
    return await get_trip_budget_summary(db, trip)


@router.get("/api/trips/{trip_id}/analytics", response_model=BudgetAnalyticsResponse)
async def get_trip_analytics(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    trip = await verify_trip_ownership(db, trip_id, current_user["id"])
    return await get_trip_budget_analytics(db, trip)


@router.get("/api/analytics")
async def get_user_analytics(
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    return await get_global_analytics(db, current_user["id"])
