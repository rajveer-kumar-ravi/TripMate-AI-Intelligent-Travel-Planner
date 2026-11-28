from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class DestinationCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    address: str = Field(default="", max_length=400)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    category: str = Field(default="attraction", max_length=60)
    rating: Optional[float] = Field(default=None, ge=0.0, le=5.0)
    user_rating: Optional[float] = Field(default=None, ge=0.0, le=5.0)
    notes: str = Field(default="", max_length=2000)
    estimated_expense: float = Field(default=0.0, ge=0.0)
    photo_url: str = Field(default="", max_length=1000)
    external_place_id: Optional[str] = Field(default=None, max_length=200)
    source: str = Field(default="manual", max_length=60)


class DestinationUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    address: Optional[str] = Field(default=None, max_length=400)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    category: Optional[str] = Field(default=None, max_length=60)
    user_rating: Optional[float] = Field(default=None, ge=0.0, le=5.0)
    notes: Optional[str] = Field(default=None, max_length=2000)
    estimated_expense: Optional[float] = Field(default=None, ge=0.0)
    photo_url: Optional[str] = Field(default=None, max_length=1000)


class DestinationResponse(BaseModel):
    id: str
    trip_id: str
    user_id: str
    name: str
    address: str = ""
    latitude: float
    longitude: float
    category: str = "attraction"
    rating: Optional[float] = None
    user_rating: Optional[float] = None
    notes: str = ""
    estimated_expense: float = 0.0
    photo_url: str = ""
    external_place_id: Optional[str] = None
    source: str = "manual"
    created_at: datetime
    updated_at: datetime
