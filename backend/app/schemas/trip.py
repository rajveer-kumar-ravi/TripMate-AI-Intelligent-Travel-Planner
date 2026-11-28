from datetime import date, datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, model_validator


class TripCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=140)
    description: str = Field(default="", max_length=2000)
    start_date: date
    end_date: date
    budget: float = Field(default=0.0, ge=0.0)
    currency: str = Field(default="USD", min_length=3, max_length=5)
    preferences: List[str] = Field(default_factory=list)
    companions: List[str] = Field(default_factory=list)
    cover_image: str = Field(default="", max_length=1000)
    primary_location: str = Field(default="", max_length=200)

    @model_validator(mode="after")
    def validate_dates(self) -> "TripCreate":
        if self.end_date < self.start_date:
            raise ValueError("end_date cannot be earlier than start_date")
        return self


class TripUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=140)
    description: Optional[str] = Field(default=None, max_length=2000)
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    budget: Optional[float] = Field(default=None, ge=0.0)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=5)
    preferences: Optional[List[str]] = None
    companions: Optional[List[str]] = None
    cover_image: Optional[str] = Field(default=None, max_length=1000)
    primary_location: Optional[str] = Field(default=None, max_length=200)
    status: Optional[str] = Field(default=None, pattern="^(planning|upcoming|ongoing|completed)$")


class TripResponse(BaseModel):
    id: str
    user_id: str
    name: str
    description: str = ""
    start_date: str
    end_date: str
    budget: float
    currency: str = "USD"
    preferences: List[str] = Field(default_factory=list)
    companions: List[str] = Field(default_factory=list)
    cover_image: str = ""
    primary_location: str = ""
    status: str = "upcoming"
    is_demo: bool = False
    destinations_count: int = 0
    days_count: int = 0
    total_estimated: float = 0.0
    total_actual: float = 0.0
    remaining_budget: float = 0.0
    budget_utilization: float = 0.0
    created_at: datetime
    updated_at: datetime


class DashboardSummary(BaseModel):
    total_trips: int
    upcoming_trips: int
    completed_trips: int
    ongoing_trips: int
    total_planned_budget: float
    total_actual_spending: float
    total_estimated_spending: float
    recent_trips: List[TripResponse]
    upcoming_activities: List[Dict[str, Any]]
    budget_chart_data: List[Dict[str, Any]]
