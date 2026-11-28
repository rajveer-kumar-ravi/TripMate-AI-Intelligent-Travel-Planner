from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    trip_id: Optional[str] = None
    session_id: Optional[str] = None


class SuggestedActivity(BaseModel):
    title: str
    description: str = ""
    day_number: int = 1
    start_time: str = "10:00"
    end_time: str = "12:00"
    expense_category: str = "activities"
    estimated_cost: float = 0.0
    destination_name: str = ""


class SuggestedDestination(BaseModel):
    name: str
    address: str = ""
    latitude: float
    longitude: float
    category: str = "attraction"
    estimated_expense: float = 0.0
    description: str = ""


class ChatMessageResponse(BaseModel):
    id: str
    session_id: str
    role: str
    content: str
    suggested_activities: List[SuggestedActivity] = Field(default_factory=list)
    suggested_destinations: List[SuggestedDestination] = Field(default_factory=list)
    ai_provider: str = "fallback"
    created_at: datetime


class ChatSessionResponse(BaseModel):
    id: str
    user_id: str
    trip_id: Optional[str] = None
    title: str
    ai_provider: str = "fallback"
    created_at: datetime
    updated_at: datetime
    messages: List[ChatMessageResponse] = Field(default_factory=list)


class OptimizeRequest(BaseModel):
    trip_id: str
    preferences_override: List[str] = Field(default_factory=list)
    focus: str = Field(default="balanced", max_length=100)


class OptimizedActivityPreview(BaseModel):
    title: str
    description: str = ""
    start_time: str
    end_time: str
    destination_id: Optional[str] = None
    destination_name: str = ""
    estimated_cost: float = 0.0
    actual_cost: float = 0.0
    expense_category: str = "activities"
    notes: str = ""


class OptimizedDayPreview(BaseModel):
    day_number: int
    date: Optional[str] = None
    title: str
    rationale: str = ""
    activities: List[OptimizedActivityPreview] = Field(default_factory=list)


class OptimizePreviewResponse(BaseModel):
    trip_id: str
    ai_provider: str
    optimizations_summary: List[str]
    conflicts_detected: List[str]
    alternative_suggestions: List[str]
    distance_notes: str
    optimized_days: List[OptimizedDayPreview]


class ApplyOptimizedItineraryRequest(BaseModel):
    trip_id: str
    confirmed: bool = Field(..., description="User must explicitly confirm before replacing itinerary")
    optimized_days: List[OptimizedDayPreview]
