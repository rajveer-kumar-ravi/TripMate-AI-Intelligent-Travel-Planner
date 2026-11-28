import json
import logging
import math
import re
from typing import Any, Dict, List, Optional, Tuple

from app.config import get_settings
from app.schemas.ai import (
    OptimizedActivityPreview,
    OptimizedDayPreview,
    OptimizePreviewResponse,
    SuggestedActivity,
    SuggestedDestination,
)

logger = logging.getLogger(__name__)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 2)


def _extract_json_block(text: str) -> Optional[Dict[str, Any]]:
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    try:
        return json.loads(cleaned)
    except Exception:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            try:
                return json.loads(cleaned[start : end + 1])
            except Exception:
                return None
    return None


def _time_to_minutes(time_str: str) -> int:
    try:
        parts = time_str.split(":")
        return int(parts[0]) * 60 + int(parts[1])
    except Exception:
        return 9 * 60


def _minutes_to_time(minutes: int) -> str:
    minutes = max(0, min(minutes, 23 * 60 + 59))
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


async def generate_chat_response(
    user_message: str,
    trip_context: Optional[Dict[str, Any]],
    history: List[Dict[str, Any]],
) -> Dict[str, Any]:
    settings = get_settings()

    if settings.GEMINI_API_KEY:
        try:
            return await _gemini_chat(
                api_key=settings.GEMINI_API_KEY,
                model=settings.GEMINI_MODEL,
                user_message=user_message,
                trip_context=trip_context,
                history=history,
            )
        except Exception as exc:
            logger.warning("Gemini API call failed, falling back to intelligent rule engine: %s", exc)

    return _fallback_chat(user_message=user_message, trip_context=trip_context)


async def _gemini_chat(
    api_key: str,
    model: str,
    user_message: str,
    trip_context: Optional[Dict[str, Any]],
    history: List[Dict[str, Any]],
) -> Dict[str, Any]:
    from google import genai

    client = genai.Client(api_key=api_key)

    context_json = json.dumps(trip_context or {}, default=str)
    history_text = "\n".join(
        f"{m.get('role', 'user').upper()}: {m.get('content', '')}" for m in history[-8:]
    )

    system_prompt = (
        "You are TripMate AI, a senior travel concierge and itinerary architect. "
        "Always ground recommendations in the user's actual trip context when provided (destinations, budget, remaining budget, days, preferences). "
        "Be budget-conscious and explain WHY each recommendation fits. "
        "NEVER tell the user you automatically edited their itinerary; instead provide structured recommendations they can add with one click. "
        "Respond strictly with valid JSON matching this schema:\n"
        "{\n"
        '  "reply": "Markdown-formatted helpful answer explaining recommendations",\n'
        '  "suggested_activities": [\n'
        '    {"title": "...", "description": "...", "day_number": 1, "start_time": "10:00", "end_time": "12:00", "expense_category": "activities", "estimated_cost": 25.0, "destination_name": "..."}\n'
        "  ],\n"
        '  "suggested_destinations": [\n'
        '    {"name": "...", "address": "...", "latitude": 34.11, "longitude": 74.86, "category": "attraction", "estimated_expense": 20.0, "description": "..."}\n'
        "  ]\n"
        "}\n"
        "Only include suggested_destinations when you are certain of real geographic coordinates; otherwise leave suggested_destinations as []."
    )

    prompt = (
        f"{system_prompt}\n\n"
        f"TRIP CONTEXT:\n{context_json}\n\n"
        f"RECENT CONVERSATION:\n{history_text}\n\n"
        f"USER QUESTION:\n{user_message}"
    )

    response = client.models.generate_content(model=model, contents=prompt)
    raw_text = getattr(response, "text", "") or ""
    parsed = _extract_json_block(raw_text)

    if not parsed or "reply" not in parsed:
        return {
            "reply": raw_text or "Here are my travel recommendations based on your query.",
            "suggested_activities": [],
            "suggested_destinations": [],
            "ai_provider": "gemini",
        }

    activities = []
    for item in parsed.get("suggested_activities", [])[:6]:
        try:
            activities.append(SuggestedActivity(**item).model_dump())
        except Exception:
            continue

    destinations = []
    for item in parsed.get("suggested_destinations", [])[:4]:
        try:
            destinations.append(SuggestedDestination(**item).model_dump())
        except Exception:
            continue

    return {
        "reply": str(parsed["reply"]),
        "suggested_activities": activities,
        "suggested_destinations": destinations,
        "ai_provider": "gemini",
    }


def _fallback_chat(user_message: str, trip_context: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    msg = user_message.lower()
    trip_name = (trip_context or {}).get("name", "your trip")
    currency = (trip_context or {}).get("currency", "USD")
    budget_info = (trip_context or {}).get("budget_summary", {})
    remaining = budget_info.get("remaining_budget")
    destinations = (trip_context or {}).get("destinations", [])
    days = (trip_context or {}).get("days", [])

    dest_names = [d.get("name", "") for d in destinations if d.get("name")]
    suggested_activities: List[Dict[str, Any]] = []
    suggested_destinations: List[Dict[str, Any]] = []

    if any(k in msg for k in ("kashmir", "srinagar", "dal lake", "gulmarg", "pahalgam", "sonamarg")):
        if "restaurant" in msg or "food" in msg or "eat" in msg or "dal lake" in msg:
            reply = (
                "### Top Food & Lakeside Stops Near Dal Lake, Srinagar\n\n"
                "Based on local proximity around Boulevard Road and Lal Chowk:\n"
                "- **Ahdoos Restaurant (Residency Rd)** — Historic spot famous for authentic Kashmiri Wazwan (*Rogan Josh*, *Gushtaba*, and *Kahwa*).\n"
                "- **Mughal Darbar (Residency Rd)** — Great mid-range option for *Yakhni* and *Seekh Kebabs*.\n"
                "- **Chai Jaai (Jhelum View, Residency Rd)** — Scenic tea room overlooking the river, ideal for *Noon Chai* and saffron *Kahwa*.\n"
                "- **Floating Market Breakfast (Dal Lake)** — Early-morning (06:00–07:30) Shikara ride past vegetable boats and hot Kahwa vendors.\n\n"
                "*Why these fit:* They cluster along the Dal Lake–Residency Road corridor, minimizing cab transfers."
            )
            suggested_activities = [
                SuggestedActivity(
                    title="Authentic Kashmiri Wazwan Lunch at Ahdoos",
                    description="Try Rogan Josh, Yakhni Pulao, and saffron Kahwa near Lal Chowk.",
                    day_number=1,
                    start_time="13:00",
                    end_time="14:30",
                    expense_category="food",
                    estimated_cost=25.0 if currency == "USD" else 1800.0,
                    destination_name="Dal Lake",
                ).model_dump(),
                SuggestedActivity(
                    title="Sunset Shikara Ride & Kahwa on Dal Lake",
                    description="Guided wooden Shikara cruise past Char Chinar and floating gardens.",
                    day_number=1,
                    start_time="17:00",
                    end_time="18:30",
                    expense_category="activities",
                    estimated_cost=18.0 if currency == "USD" else 1200.0,
                    destination_name="Dal Lake",
                ).model_dump(),
            ]
            suggested_destinations = [
                SuggestedDestination(
                    name="Ahdoos Restaurant",
                    address="Residency Rd, Srinagar, Jammu and Kashmir",
                    latitude=34.0736,
                    longitude=74.8065,
                    category="restaurant",
                    estimated_expense=25.0 if currency == "USD" else 1800.0,
                    description="Iconic Kashmiri Wazwan dining near Dal Lake.",
                ).model_dump()
            ]
        elif "budget" in msg:
            reply = (
                "### Budget-Friendly Places in Kashmir\n\n"
                "1. **Mughal Gardens Circuit (Nishat, Shalimar, Chashme Shahi)** — Very low entry fees and walkable gardens along Dal Lake.\n"
                "2. **Hazratbal & Old City Heritage Walk** — Free entry, historic architecture, and affordable local bakeries (*Lavasa* & *Sheermal*).\n"
                "3. **Shankaracharya Hill Viewpoint** — Panoramic views over Srinagar without costly cable cars.\n"
                "4. **Shared Sumo / Local Cab to Pahalgam or Sonamarg** — Cuts inter-valley transport costs compared to private full-day charters.\n"
            )
            suggested_activities = [
                SuggestedActivity(
                    title="Mughal Gardens Heritage Circuit",
                    description="Visit Nishat Bagh and Shalimar Bagh along Boulevard Road.",
                    day_number=2,
                    start_time="09:30",
                    end_time="12:30",
                    expense_category="activities",
                    estimated_cost=8.0 if currency == "USD" else 600.0,
                    destination_name="Nishat Bagh Mughal Garden",
                ).model_dump()
            ]
        else:
            reply = (
                "### 3-Day Srinagar & Kashmir Valley Blueprint\n\n"
                "- **Day 1 — Srinagar & Dal Lake:** Check into a Dal Lake houseboat, tour Nishat Bagh & Shalimar Bagh along Boulevard Rd, and take a sunset Shikara ride.\n"
                "- **Day 2 — Gulmarg Alpine Day Trip:** Early departure (~2 hrs by road) for Gulmarg Gondola Phase 1 & 2, meadow walks, and warm Kashmiri tea.\n"
                "- **Day 3 — Pahalgam or Sonamarg:** Explore Lidder River banks and Betaab Valley (or Thajiwas Glacier in Sonamarg), returning for souvenir shopping at Polo View Market.\n\n"
                "Use the **Add to Itinerary** buttons below to add any of these suggestions without overwriting your existing plan."
            )
            suggested_activities = [
                SuggestedActivity(
                    title="Morning Shikara Floating Market Tour",
                    description="Visit Dal Lake's early-morning vegetable & flower market by boat.",
                    day_number=1,
                    start_time="06:30",
                    end_time="08:00",
                    expense_category="activities",
                    estimated_cost=15.0 if currency == "USD" else 1000.0,
                    destination_name="Dal Lake",
                ).model_dump(),
                SuggestedActivity(
                    title="Gulmarg Gondola Phase 1 & 2 Ascent",
                    description="Scenic cable car ride up Apharwat Peak with panoramic Himalayan views.",
                    day_number=2,
                    start_time="10:00",
                    end_time="13:30",
                    expense_category="activities",
                    estimated_cost=35.0 if currency == "USD" else 2600.0,
                    destination_name="Gulmarg Gondola",
                ).model_dump(),
                SuggestedActivity(
                    title="Betaab Valley Riverside Walk",
                    description="Leisurely walk along Lidder River in Pahalgam.",
                    day_number=3,
                    start_time="10:30",
                    end_time="13:00",
                    expense_category="activities",
                    estimated_cost=12.0 if currency == "USD" else 900.0,
                    destination_name="Pahalgam Valley",
                ).model_dump(),
            ]
            suggested_destinations = [
                SuggestedDestination(
                    name="Dal Lake",
                    address="Srinagar, Jammu and Kashmir",
                    latitude=34.1106,
                    longitude=74.8683,
                    category="nature",
                    estimated_expense=20.0 if currency == "USD" else 1500.0,
                    description="Iconic alpine lake known for houseboats and Shikara rides.",
                ).model_dump(),
                SuggestedDestination(
                    name="Gulmarg Gondola",
                    address="Gulmarg, Jammu and Kashmir",
                    latitude=34.0484,
                    longitude=74.3805,
                    category="adventure",
                    estimated_expense=35.0 if currency == "USD" else 2600.0,
                    description="High-altitude cable car & ski meadow.",
                ).model_dump(),
            ]

    elif "pack" in msg:
        dest_text = ", ".join(dest_names[:4]) if dest_names else "your destinations"
        reply = (
            f"### Smart Packing Checklist for {trip_name}\n\n"
            f"Tailored for **{dest_text}**:\n"
            "- **Layering & Weather:** Breathable base layers, lightweight fleece, packable waterproof shell, and comfortable walking shoes with good grip.\n"
            "- **Documents & Money:** Printed + offline copies of ID/passport, hotel vouchers, flight tickets (store them in your **Document Vault**), and small-denomination local cash.\n"
            "- **Tech & Health:** Power bank, universal adapter, offline map download, sunscreen, lip balm, and personal medications.\n"
        )

    elif "rain" in msg or "weather" in msg or "alternative" in msg:
        reply = (
            f"### Rainy-Day & Backup Alternatives for {trip_name}\n\n"
            "If outdoor sightseeing is rained out:\n"
            "1. **Indoor Cultural & Craft Stops:** Visit local artisan workshops, heritage museums, or historic covered markets.\n"
            "2. **Extended Culinary Experiences:** Swap outdoor hikes for a slow regional tasting lunch or traditional tea house.\n"
            "3. **Logistics Shift:** Move shopping and souvenir errands to the rainy window, freeing sunny slots for viewpoints and parks.\n"
        )
        suggested_activities = [
            SuggestedActivity(
                title="Local Heritage Museum & Artisan Craft Tour",
                description="Indoor cultural backup plan featuring regional handicrafts and tea tasting.",
                day_number=max(1, len(days)),
                start_time="14:00",
                end_time="16:00",
                expense_category="activities",
                estimated_cost=15.0 if currency == "USD" else 1000.0,
                destination_name=dest_names[0] if dest_names else "",
            ).model_dump()
        ]

    elif "day 2" in msg or "day" in msg or "visit" in msg or "near" in msg:
        day_summary = ""
        if days:
            day2 = days[1] if len(days) > 1 else days[0]
            acts = [a.get("title") for a in day2.get("activities", [])]
            day_summary = (
                f"On **Day {day2.get('day_number')} ({day2.get('title') or 'Itinerary'})**, you currently have: "
                + (", ".join(acts) if acts else "no activities scheduled yet")
                + ".\n\n"
            )
        budget_note = (
            f"Your remaining budget is **{currency} {remaining:,.2f}**.\n\n"
            if remaining is not None
            else ""
        )
        focus_place = dest_names[0] if dest_names else "your selected area"
        reply = (
            f"### Personalized Recommendations for {trip_name}\n\n"
            f"{day_summary}{budget_note}"
            f"Suggested additions near **{focus_place}**:\n"
            "- **Morning Cultural Landmark** (09:30–11:30) — Beat crowds and enjoy crisp morning light.\n"
            "- **Local Neighborhood Food Walk** (12:30–14:00) — High value, authentic flavors without tourist markups.\n"
            "- **Golden Hour Viewpoint** (16:30–18:00) — Relaxed pacing with minimal extra transit.\n"
        )
        suggested_activities = [
            SuggestedActivity(
                title=f"Guided Morning Exploration near {focus_place}",
                description="Chronologically scheduled morning slot to beat midday crowds.",
                day_number=2 if len(days) >= 2 else 1,
                start_time="09:30",
                end_time="11:30",
                expense_category="activities",
                estimated_cost=20.0 if currency == "USD" else 1200.0,
                destination_name=focus_place,
            ).model_dump(),
            SuggestedActivity(
                title="Local Culinary Tasting Lunch",
                description="Authentic regional meal at a well-reviewed neighborhood spot.",
                day_number=2 if len(days) >= 2 else 1,
                start_time="12:30",
                end_time="14:00",
                expense_category="food",
                estimated_cost=18.0 if currency == "USD" else 1000.0,
                destination_name=focus_place,
            ).model_dump(),
        ]

    else:
        budget_line = (
            f"Remaining trip budget: **{currency} {remaining:,.2f}**."
            if remaining is not None
            else "Set a trip budget to get tailored cost breakdowns."
        )
        places_line = ", ".join(dest_names) if dest_names else "no destinations added yet"
        reply = (
            f"### TripMate AI Insights for {trip_name}\n\n"
            f"- **Current Destinations:** {places_line}\n"
            f"- **Budget Status:** {budget_line}\n"
            f"- **Scheduled Days:** {len(days)} day(s)\n\n"
            "I can help you with:\n"
            "- Building day-by-day plans (try asking: *\"What should I visit on day 2?\"*)\n"
            "- Finding budget-friendly stops or restaurants near your destinations\n"
            "- Rainy-day backup alternatives and smart packing lists\n"
            "- Optimizing route order via the **AI Itinerary Optimizer**\n\n"
            "*(Running in local intelligent fallback mode — add `GEMINI_API_KEY` in `backend/.env` to enable live Gemini 2.5 Flash reasoning.)*"
        )

    return {
        "reply": reply,
        "suggested_activities": suggested_activities,
        "suggested_destinations": suggested_destinations,
        "ai_provider": "fallback",
    }


def _detect_conflicts(days: List[Dict[str, Any]]) -> List[str]:
    conflicts: List[str] = []
    for day in days:
        acts = sorted(day.get("activities", []), key=lambda a: _time_to_minutes(a.get("start_time", "09:00")))
        for i in range(len(acts) - 1):
            curr = acts[i]
            nxt = acts[i + 1]
            curr_end = _time_to_minutes(curr.get("end_time", "10:00"))
            nxt_start = _time_to_minutes(nxt.get("start_time", "10:00"))
            if curr_end > nxt_start:
                conflicts.append(
                    f"Day {day.get('day_number')}: '{curr.get('title')}' ({curr.get('start_time')}-{curr.get('end_time')}) "
                    f"overlaps with '{nxt.get('title')}' ({nxt.get('start_time')}-{nxt.get('end_time')})."
                )
    return conflicts


async def generate_itinerary_optimization(
    trip_context: Dict[str, Any],
    preferences_override: List[str],
    focus: str,
) -> OptimizePreviewResponse:
    settings = get_settings()
    destinations = trip_context.get("destinations", [])
    days = trip_context.get("days", [])
    conflicts_detected = _detect_conflicts(days)

    dest_by_id = {d["id"]: d for d in destinations if d.get("id")}
    dest_by_name = {d["name"].lower(): d for d in destinations if d.get("name")}

    if settings.GEMINI_API_KEY:
        try:
            return await _gemini_optimize(
                api_key=settings.GEMINI_API_KEY,
                model=settings.GEMINI_MODEL,
                trip_context=trip_context,
                preferences_override=preferences_override,
                focus=focus,
                conflicts_detected=conflicts_detected,
            )
        except Exception as exc:
            logger.warning("Gemini itinerary optimizer failed, using geometric fallback: %s", exc)

    return _fallback_optimize(
        trip_context=trip_context,
        dest_by_id=dest_by_id,
        dest_by_name=dest_by_name,
        conflicts_detected=conflicts_detected,
        preferences_override=preferences_override,
        focus=focus,
    )


async def _gemini_optimize(
    api_key: str,
    model: str,
    trip_context: Dict[str, Any],
    preferences_override: List[str],
    focus: str,
    conflicts_detected: List[str],
) -> OptimizePreviewResponse:
    from google import genai

    client = genai.Client(api_key=api_key)

    prompt = (
        "You are an expert travel itinerary optimizer. Analyze the trip JSON below and produce a conflict-free, "
        "geographically clustered day-wise schedule. Keep all real destination IDs and names intact. "
        "NEVER invent precise driving durations or road distances; only mention approximate straight-line coordinates/proximity if relevant. "
        f"Preferences override: {preferences_override or trip_context.get('preferences', [])}. Optimization focus: {focus}.\n\n"
        f"DETECTED TIME CONFLICTS: {json.dumps(conflicts_detected)}\n"
        f"TRIP CONTEXT: {json.dumps(trip_context, default=str)}\n\n"
        "Respond strictly in JSON matching:\n"
        "{\n"
        '  "optimizations_summary": ["..."],\n'
        '  "alternative_suggestions": ["..."],\n'
        '  "distance_notes": "...",\n'
        '  "optimized_days": [\n'
        "    {\n"
        '      "day_number": 1,\n'
        '      "date": "2026-06-01",\n'
        '      "title": "...",\n'
        '      "rationale": "...",\n'
        '      "activities": [\n'
        '        {"title": "...", "description": "...", "start_time": "09:00", "end_time": "11:00", "destination_id": null, "destination_name": "...", "estimated_cost": 0.0, "actual_cost": 0.0, "expense_category": "activities", "notes": ""}\n'
        "      ]\n"
        "    }\n"
        "  ]\n"
        "}"
    )

    response = client.models.generate_content(model=model, contents=prompt)
    parsed = _extract_json_block(getattr(response, "text", "") or "")
    if not parsed or "optimized_days" not in parsed:
        raise ValueError("Invalid JSON response from Gemini optimizer")

    optimized_days = [OptimizedDayPreview(**d) for d in parsed["optimized_days"]]
    return OptimizePreviewResponse(
        trip_id=trip_context["id"],
        ai_provider="gemini",
        optimizations_summary=parsed.get("optimizations_summary", ["Schedule optimized using Gemini reasoning."]),
        conflicts_detected=conflicts_detected,
        alternative_suggestions=parsed.get("alternative_suggestions", []),
        distance_notes=parsed.get(
            "distance_notes",
            "Grouped nearby destinations using available coordinates.",
        ),
        optimized_days=optimized_days,
    )


def _fallback_optimize(
    trip_context: Dict[str, Any],
    dest_by_id: Dict[str, Dict[str, Any]],
    dest_by_name: Dict[str, Dict[str, Any]],
    conflicts_detected: List[str],
    preferences_override: List[str],
    focus: str,
) -> OptimizePreviewResponse:
    days = trip_context.get("days", [])
    destinations = trip_context.get("destinations", [])
    trip_budget = float(trip_context.get("budget") or 0.0)
    currency = trip_context.get("currency", "USD")

    # Collect all existing activities
    all_activities: List[Dict[str, Any]] = []
    for day in days:
        for act in day.get("activities", []):
            all_activities.append(act)

    def resolve_coords(act: Dict[str, Any]) -> Tuple[float, float]:
        did = act.get("destination_id")
        if did and did in dest_by_id:
            return float(dest_by_id[did]["latitude"]), float(dest_by_id[did]["longitude"])
        dname = (act.get("destination_name") or "").lower()
        if dname and dname in dest_by_name:
            return float(dest_by_name[dname]["latitude"]), float(dest_by_name[dname]["longitude"])
        if destinations:
            return float(destinations[0]["latitude"]), float(destinations[0]["longitude"])
        return 0.0, 0.0

    # Nearest-neighbor ordering of activities that have coordinates to minimize back-and-forth transit
    remaining = list(all_activities)
    ordered_acts: List[Dict[str, Any]] = []
    if remaining:
        current = remaining.pop(0)
        ordered_acts.append(current)
        curr_lat, curr_lon = resolve_coords(current)
        while remaining:
            best_idx = 0
            best_dist = float("inf")
            for idx, candidate in enumerate(remaining):
                c_lat, c_lon = resolve_coords(candidate)
                d = haversine_km(curr_lat, curr_lon, c_lat, c_lon)
                if d < best_dist:
                    best_dist = d
                    best_idx = idx
            nxt = remaining.pop(best_idx)
            ordered_acts.append(nxt)
            curr_lat, curr_lon = resolve_coords(nxt)

    # Measure original vs optimized straight-line span
    def route_span(acts_list: List[Dict[str, Any]]) -> float:
        total = 0.0
        for i in range(len(acts_list) - 1):
            a_lat, a_lon = resolve_coords(acts_list[i])
            b_lat, b_lon = resolve_coords(acts_list[i + 1])
            if (a_lat, a_lon) != (0.0, 0.0) and (b_lat, b_lon) != (0.0, 0.0):
                total += haversine_km(a_lat, a_lon, b_lat, b_lon)
        return round(total, 2)

    orig_span = route_span(all_activities)
    new_span = route_span(ordered_acts)

    num_days = max(1, len(days))
    optimized_days: List[OptimizedDayPreview] = []

    if not ordered_acts and destinations:
        # Generate clean balanced starter slots from existing destinations
        per_day = max(1, math.ceil(len(destinations) / num_days))
        for d_idx in range(num_days):
            day_meta = days[d_idx] if d_idx < len(days) else {}
            chunk = destinations[d_idx * per_day : (d_idx + 1) * per_day]
            slot_acts: List[OptimizedActivityPreview] = []
            cursor_min = 9 * 60
            for dest in chunk:
                slot_acts.append(
                    OptimizedActivityPreview(
                        title=f"Explore {dest['name']}",
                        description=dest.get("notes") or f"Visit {dest['name']} ({dest.get('category', 'attraction')}).",
                        start_time=_minutes_to_time(cursor_min),
                        end_time=_minutes_to_time(cursor_min + 120),
                        destination_id=dest["id"],
                        destination_name=dest["name"],
                        estimated_cost=float(dest.get("estimated_expense") or 0.0),
                        actual_cost=0.0,
                        expense_category="activities",
                        notes="Auto-scheduled from trip destinations",
                    )
                )
                cursor_min += 150
            optimized_days.append(
                OptimizedDayPreview(
                    day_number=d_idx + 1,
                    date=day_meta.get("date"),
                    title=day_meta.get("title") or f"Day {d_idx + 1}: Clustered Route",
                    rationale="Generated conflict-free slots from your saved destinations.",
                    activities=slot_acts,
                )
            )
    else:
        chunk_size = max(1, math.ceil(len(ordered_acts) / num_days)) if ordered_acts else 0
        for d_idx in range(num_days):
            day_meta = days[d_idx] if d_idx < len(days) else {}
            chunk = ordered_acts[d_idx * chunk_size : (d_idx + 1) * chunk_size] if chunk_size else []
            slotted: List[OptimizedActivityPreview] = []
            cursor_min = 9 * 60
            for act in chunk:
                orig_dur = max(
                    45,
                    _time_to_minutes(act.get("end_time", "10:30")) - _time_to_minutes(act.get("start_time", "09:00")),
                )
                orig_dur = min(orig_dur, 240)
                start_str = _minutes_to_time(cursor_min)
                end_str = _minutes_to_time(cursor_min + orig_dur)
                cursor_min += orig_dur + 30  # 30-min buffer between activities

                slotted.append(
                    OptimizedActivityPreview(
                        title=act.get("title", "Activity"),
                        description=act.get("description", ""),
                        start_time=start_str,
                        end_time=end_str,
                        destination_id=act.get("destination_id"),
                        destination_name=act.get("destination_name", ""),
                        estimated_cost=float(act.get("estimated_cost") or 0.0),
                        actual_cost=float(act.get("actual_cost") or 0.0),
                        expense_category=act.get("expense_category", "activities"),
                        notes=act.get("notes", ""),
                    )
                )
            optimized_days.append(
                OptimizedDayPreview(
                    day_number=day_meta.get("day_number") or (d_idx + 1),
                    date=day_meta.get("date"),
                    title=day_meta.get("title") or f"Day {d_idx + 1}: Proximity-Ordered Plan",
                    rationale="Activities grouped by nearest coordinates with 30-minute transition buffers.",
                    activities=slotted,
                )
            )

    summary = [
        f"Reordered {len(ordered_acts)} activities across {num_days} day(s) by geographic proximity.",
        f"Resolved {len(conflicts_detected)} scheduling overlap(s) using 30-minute buffers."
        if conflicts_detected
        else "Verified all time slots are free of overlaps.",
    ]
    if preferences_override:
        summary.append(f"Applied preference focus: {', '.join(preferences_override)} ({focus}).")

    total_est = sum(float(a.get("estimated_cost") or 0.0) for a in all_activities)
    alternatives = []
    if trip_budget > 0 and total_est > trip_budget:
        alternatives.append(
            f"Estimated activity costs ({currency} {total_est:,.2f}) exceed trip budget ({currency} {trip_budget:,.2f}); "
            "consider replacing paid tours with free local parks or walking circuits."
        )
    else:
        alternatives.append("Keep an indoor museum or café option near each day's cluster as a rainy-day backup.")

    if orig_span > 0:
        diff = round(orig_span - new_span, 2)
        if diff > 0:
            distance_notes = (
                f"Straight-line Haversine span reduced from {orig_span} km to {new_span} km "
                f"(~{diff} km less back-and-forth across coordinates; road travel times depend on local traffic)."
            )
        else:
            distance_notes = f"Total straight-line Haversine span across stops is {new_span} km."
    else:
        distance_notes = "Add latitude/longitude destinations to activities for coordinate distance optimization."

    return OptimizePreviewResponse(
        trip_id=trip_context["id"],
        ai_provider="fallback",
        optimizations_summary=summary,
        conflicts_detected=conflicts_detected,
        alternative_suggestions=alternatives,
        distance_notes=distance_notes,
        optimized_days=optimized_days,
    )
