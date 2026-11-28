from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field


class UserRegister(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    default_currency: str = Field(default="USD", min_length=3, max_length=5)
    travel_preferences: List[str] = Field(default_factory=list)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class UserUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    default_currency: Optional[str] = Field(default=None, min_length=3, max_length=5)
    travel_preferences: Optional[List[str]] = None
    notifications_enabled: Optional[bool] = None


class UserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    default_currency: str = "USD"
    travel_preferences: List[str] = Field(default_factory=list)
    notifications_enabled: bool = True
    created_at: datetime
    updated_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
