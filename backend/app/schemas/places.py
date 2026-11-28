from typing import List, Optional

from pydantic import BaseModel


class PlaceSearchResult(BaseModel):
    place_id: str
    name: str
    address: str
    latitude: float
    longitude: float
    category: str
    rating: Optional[float] = None
    photo_url: str = ""
    provider: str  # google_places | openstreetmap_nominatim | offline_fallback


class PlaceSearchResponse(BaseModel):
    query: str
    provider: str
    results: List[PlaceSearchResult]
