import logging
from typing import List, Optional

import httpx

from app.config import get_settings
from app.schemas.places import PlaceSearchResponse, PlaceSearchResult

logger = logging.getLogger(__name__)

# Curated offline fallback catalog with real coordinates and NO fabricated ratings.
OFFLINE_PLACES_CATALOG: List[PlaceSearchResult] = [
    PlaceSearchResult(
        place_id="offline_dal_lake",
        name="Dal Lake",
        address="Dal Lake, Srinagar, Jammu and Kashmir 190001, India",
        latitude=34.1106,
        longitude=74.8683,
        category="nature",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_gulmarg",
        name="Gulmarg Gondola & Meadow",
        address="Gulmarg, Baramulla, Jammu and Kashmir 193403, India",
        latitude=34.0484,
        longitude=74.3805,
        category="adventure",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_pahalgam",
        name="Pahalgam & Betaab Valley",
        address="Pahalgam, Anantnag, Jammu and Kashmir 192126, India",
        latitude=34.0161,
        longitude=75.3150,
        category="nature",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_sonamarg",
        name="Sonamarg & Thajiwas Glacier",
        address="Sonamarg, Ganderbal, Jammu and Kashmir 191203, India",
        latitude=34.2996,
        longitude=75.2932,
        category="nature",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_nishat_bagh",
        name="Nishat Bagh Mughal Garden",
        address="Boulevard Rd, Nishat, Srinagar, Jammu and Kashmir 191121, India",
        latitude=34.1246,
        longitude=74.8801,
        category="landmark",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_shalimar_bagh",
        name="Shalimar Bagh Mughal Garden",
        address="Chinar Chowk, Shalimar, Srinagar, Jammu and Kashmir 191121, India",
        latitude=34.1492,
        longitude=74.8732,
        category="landmark",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_shankaracharya",
        name="Shankaracharya Temple",
        address="Durgjan, Srinagar, Jammu and Kashmir 190001, India",
        latitude=34.0793,
        longitude=74.8434,
        category="culture",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_ahdoos",
        name="Ahdoos Restaurant",
        address="Residency Rd, Lal Chowk, Srinagar, Jammu and Kashmir 190001, India",
        latitude=34.0736,
        longitude=74.8065,
        category="restaurant",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_paris_eiffel",
        name="Eiffel Tower",
        address="Champ de Mars, 5 Av. Anatole France, 75007 Paris, France",
        latitude=48.8584,
        longitude=2.2945,
        category="landmark",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_tokyo_shibuya",
        name="Shibuya Crossing",
        address="2-2-1 Dogenzaka, Shibuya City, Tokyo 150-0043, Japan",
        latitude=35.6595,
        longitude=139.7004,
        category="landmark",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
    PlaceSearchResult(
        place_id="offline_nyc_central_park",
        name="Central Park",
        address="New York, NY, United States",
        latitude=40.7829,
        longitude=-73.9654,
        category="nature",
        rating=None,
        photo_url="",
        provider="offline_fallback",
    ),
]


def _normalize_category(raw_type: str) -> str:
    val = (raw_type or "").lower()
    if any(k in val for k in ("restaurant", "cafe", "food", "bakery", "bar")):
        return "restaurant"
    if any(k in val for k in ("hotel", "hostel", "lodging", "resort", "guest_house", "houseboat")):
        return "hotel"
    if any(k in val for k in ("park", "lake", "peak", "glacier", "valley", "garden", "natural", "beach")):
        return "nature"
    if any(k in val for k in ("museum", "temple", "mosque", "church", "monument", "historic", "shrine")):
        return "culture"
    if any(k in val for k in ("airport", "station", "transit", "bus", "railway")):
        return "transport"
    if any(k in val for k in ("city", "town", "village", "administrative")):
        return "city"
    return "attraction"


async def search_places(query: str, limit: int = 8) -> PlaceSearchResponse:
    settings = get_settings()
    cleaned_query = query.strip()
    if not cleaned_query:
        return PlaceSearchResponse(query="", provider="none", results=[])

    if settings.GOOGLE_PLACES_API_KEY:
        try:
            google_results = await _search_google_places(cleaned_query, settings.GOOGLE_PLACES_API_KEY, limit)
            if google_results:
                return PlaceSearchResponse(
                    query=cleaned_query,
                    provider="google_places",
                    results=google_results,
                )
        except Exception as exc:
            logger.warning("Google Places search failed, falling back to OpenStreetMap Nominatim: %s", exc)

    try:
        osm_results = await _search_nominatim(cleaned_query, limit)
        if osm_results:
            return PlaceSearchResponse(
                query=cleaned_query,
                provider="openstreetmap_nominatim",
                results=osm_results,
            )
    except Exception as exc:
        logger.warning("OpenStreetMap Nominatim unreachable (%s). Using offline fallback catalog.", exc)

    q_lower = cleaned_query.lower()
    offline_matches = [
        place
        for place in OFFLINE_PLACES_CATALOG
        if q_lower in place.name.lower() or q_lower in place.address.lower() or q_lower in place.category.lower()
    ][:limit]

    return PlaceSearchResponse(
        query=cleaned_query,
        provider="offline_fallback",
        results=offline_matches,
    )


async def get_place_details(place_id: str) -> Optional[PlaceSearchResult]:
    settings = get_settings()

    for place in OFFLINE_PLACES_CATALOG:
        if place.place_id == place_id:
            return place

    if settings.GOOGLE_PLACES_API_KEY and not place_id.startswith(("osm_", "offline_")):
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    f"https://places.googleapis.com/v1/places/{place_id}",
                    headers={
                        "X-Goog-Api-Key": settings.GOOGLE_PLACES_API_KEY,
                        "X-Goog-FieldMask": "id,displayName,formattedAddress,location,rating,types,photos",
                    },
                )
                if resp.status_code == 200:
                    item = resp.json()
                    loc = item.get("location", {})
                    photos = item.get("photos", [])
                    photo_url = ""
                    if photos:
                        photo_name = photos[0].get("name", "")
                        if photo_name:
                            photo_url = (
                                f"https://places.googleapis.com/v1/{photo_name}/media"
                                f"?maxWidthPx=800&key={settings.GOOGLE_PLACES_API_KEY}"
                            )
                    types = item.get("types", [])
                    return PlaceSearchResult(
                        place_id=item.get("id", place_id),
                        name=item.get("displayName", {}).get("text", "Unknown Place"),
                        address=item.get("formattedAddress", ""),
                        latitude=float(loc.get("latitude", 0.0)),
                        longitude=float(loc.get("longitude", 0.0)),
                        category=_normalize_category(types[0] if types else "attraction"),
                        rating=item.get("rating"),
                        photo_url=photo_url,
                        provider="google_places",
                    )
        except Exception as exc:
            logger.warning("Google Place details lookup failed: %s", exc)

    if place_id.startswith("osm_"):
        osm_id = place_id.replace("osm_", "")
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.get(
                    "https://nominatim.openstreetmap.org/lookup",
                    params={"osm_ids": osm_id, "format": "jsonv2"},
                    headers={"User-Agent": "TripMateAI/1.0 (travel-planner)"},
                )
                if resp.status_code == 200 and resp.json():
                    item = resp.json()[0]
                    return PlaceSearchResult(
                        place_id=place_id,
                        name=item.get("name") or item.get("display_name", "").split(",")[0],
                        address=item.get("display_name", ""),
                        latitude=float(item["lat"]),
                        longitude=float(item["lon"]),
                        category=_normalize_category(item.get("type") or item.get("category") or ""),
                        rating=None,
                        photo_url="",
                        provider="openstreetmap_nominatim",
                    )
        except Exception as exc:
            logger.warning("Nominatim lookup failed: %s", exc)

    return None


async def _search_google_places(query: str, api_key: str, limit: int) -> List[PlaceSearchResult]:
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.post(
            "https://places.googleapis.com/v1/places:searchText",
            headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": api_key,
                "X-Goog-FieldMask": (
                    "places.id,places.displayName,places.formattedAddress,"
                    "places.location,places.rating,places.types,places.photos"
                ),
            },
            json={"textQuery": query, "maxResultCount": min(limit, 10)},
        )
        resp.raise_for_status()
        data = resp.json()

    results: List[PlaceSearchResult] = []
    for item in data.get("places", []):
        loc = item.get("location", {})
        types = item.get("types", [])
        photos = item.get("photos", [])
        photo_url = ""
        if photos:
            photo_name = photos[0].get("name", "")
            if photo_name:
                photo_url = (
                    f"https://places.googleapis.com/v1/{photo_name}/media"
                    f"?maxWidthPx=800&key={api_key}"
                )
        results.append(
            PlaceSearchResult(
                place_id=item.get("id", ""),
                name=item.get("displayName", {}).get("text", query),
                address=item.get("formattedAddress", ""),
                latitude=float(loc.get("latitude", 0.0)),
                longitude=float(loc.get("longitude", 0.0)),
                category=_normalize_category(types[0] if types else "attraction"),
                rating=item.get("rating"),
                photo_url=photo_url,
                provider="google_places",
            )
        )
    return results


async def _search_nominatim(query: str, limit: int) -> List[PlaceSearchResult]:
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(
            "https://nominatim.openstreetmap.org/search",
            params={
                "q": query,
                "format": "jsonv2",
                "addressdetails": 1,
                "limit": min(limit, 15),
            },
            headers={"User-Agent": "TripMateAI/1.0 (travel-planner)"},
        )
        resp.raise_for_status()
        items = resp.json()

    results: List[PlaceSearchResult] = []
    for item in items:
        osm_type = (item.get("osm_type") or "node")[0].upper()
        osm_id = item.get("osm_id", "")
        display_name = item.get("display_name", "")
        short_name = item.get("name") or (display_name.split(",")[0] if display_name else query)
        results.append(
            PlaceSearchResult(
                place_id=f"osm_{osm_type}{osm_id}",
                name=short_name,
                address=display_name,
                latitude=float(item["lat"]),
                longitude=float(item["lon"]),
                category=_normalize_category(item.get("type") or item.get("category") or ""),
                rating=None,  # Never fabricate ratings when using Nominatim
                photo_url="",
                provider="openstreetmap_nominatim",
            )
        )
    return results
