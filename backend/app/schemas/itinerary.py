from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class ItineraryDayCreate(BaseModel):
    day_number: Optional[int] = Field(default=None, ge=1)
    date: Optional[str] = Field(default=None, max_length=32)
    title: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=2000)


class ItineraryDayUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=200)
    date: Optional[str] = Field(default=None, max_length=32)
    notes: Optional[str] = Field(default=None, max_length=2000)


class ActivityCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)
    start_time: str = Field(default="09:00", pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    end_time: str = Field(default="10:30", pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    destination_id: Optional[str] = None
    destination_name: str = Field(default="", max_length=200)
    estimated_cost: float = Field(default=0.0, ge=0.0)
    actual_cost: float = Field(default=0.0, ge=0.0)
    expense_category: str = Field(default="activities", max_length=60)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=5)
    notes: str = Field(default="", max_length=2000)
    order: Optional[int] = Field(default=None, ge=0)


class ActivityUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    start_time: Optional[str] = Field(default=None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    end_time: Optional[str] = Field(default=None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    destination_id: Optional[str] = None
    destination_name: Optional[str] = Field(default=None, max_length=200)
    estimated_cost: Optional[float] = Field(default=None, ge=0.0)
    actual_cost: Optional[float] = Field(default=None, ge=0.0)
    expense_category: Optional[str] = Field(default=None, max_length=60)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=5)
    notes: Optional[str] = Field(default=None, max_length=2000)
    order: Optional[int] = Field(default=None, ge=0)
    day_id: Optional[str] = None


class ActivityReorderRequest(BaseModel):
    activity_ids: List[str] = Field(..., min_length=1)


class ActivityResponse(BaseModel):
    id: str
    trip_id: str
    day_id: str
    user_id: str
    title: str
    description: str = ""
    start_time: str
    end_time: str
    destination_id: Optional[str] = None
    destination_name: str = ""
    estimated_cost: float = 0.0
    actual_cost: float = 0.0
    expense_category: str = "activities"
    currency: str = "USD"
    notes: str = ""
    order: int = 0
    created_at: datetime
    updated_at: datetime


class ItineraryDayResponse(BaseModel):
    id: str
    trip_id: str
    user_id: str
    day_number: int
    date: Optional[str] = None
    title: str = ""
    notes: str = ""
    activities: List[ActivityResponse] = Field(default_factory=list)
    day_estimated_cost: float = 0.0
    day_actual_cost: float = 0.0
    created_at: datetime
    updated_at: datetime


class ItineraryResponse(BaseModel):
    trip_id: str
    days: List[ItineraryDayResponse]
