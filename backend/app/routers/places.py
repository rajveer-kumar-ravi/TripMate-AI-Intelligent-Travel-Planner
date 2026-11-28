from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.middleware.auth import get_current_user
from app.schemas.places import PlaceSearchResponse, PlaceSearchResult
from app.services.places_service import get_place_details, search_places

router = APIRouter(prefix="/api/places", tags=["Places Discovery"])


@router.get("/search", response_model=PlaceSearchResponse)
async def search_places_endpoint(
    q: str = Query(..., min_length=1, max_length=200),
    limit: int = Query(default=8, ge=1, le=15),
    current_user: dict = Depends(get_current_user),
):
    return await search_places(query=q, limit=limit)


@router.get("/{place_id}", response_model=PlaceSearchResult)
async def get_place_endpoint(
    place_id: str,
    current_user: dict = Depends(get_current_user),
):
    place = await get_place_details(place_id)
    if not place:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Place not found")
    return place
