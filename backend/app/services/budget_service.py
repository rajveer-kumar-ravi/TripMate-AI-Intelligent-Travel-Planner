from datetime import date
from typing import Any, Dict, List

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import serialize_doc
from app.schemas.budget import (
    BudgetAnalyticsResponse,
    BudgetSummary,
    CategoryBreakdown,
    DailyExpense,
)


def compute_trip_status(trip_doc: Dict[str, Any]) -> str:
    explicit_status = trip_doc.get("status")
    if explicit_status in {"planning", "upcoming", "ongoing", "completed"}:
        # Allow explicit completed status to remain completed, otherwise derive from dates if needed
        if explicit_status == "completed":
            return "completed"
    today_iso = date.today().isoformat()
    start_str = str(trip_doc.get("start_date", ""))
    end_str = str(trip_doc.get("end_date", ""))
    if end_str and end_str < today_iso:
        return "completed"
    if start_str and end_str and start_str <= today_iso <= end_str:
        return "ongoing"
    return explicit_status or "upcoming"


def build_budget_summary(
    trip_id: str,
    trip_budget: float,
    currency: str,
    activities: List[Dict[str, Any]],
) -> BudgetSummary:
    total_estimated = round(sum(float(a.get("estimated_cost") or 0.0) for a in activities), 2)
    total_actual = round(sum(float(a.get("actual_cost") or 0.0) for a in activities), 2)
    trip_budget = round(float(trip_budget or 0.0), 2)
    remaining_budget = round(trip_budget - total_actual, 2)

    if trip_budget > 0:
        budget_utilization = round((total_actual / trip_budget) * 100.0, 2)
        estimated_utilization = round((total_estimated / trip_budget) * 100.0, 2)
    else:
        budget_utilization = 0.0
        estimated_utilization = 0.0

    is_over_budget = trip_budget > 0 and total_actual > trip_budget

    if trip_budget <= 0:
        warning_level = "caution" if total_actual > 0 else "safe"
        warning_message = "Set a total trip budget to track utilization."
    elif total_actual > trip_budget:
        over_by = round(total_actual - trip_budget, 2)
        warning_level = "exceeded"
        warning_message = f"Actual spending exceeds budget by {currency} {over_by:,.2f}."
    elif budget_utilization >= 80.0:
        warning_level = "caution"
        warning_message = f"{budget_utilization:.1f}% of your trip budget has been spent."
    else:
        warning_level = "safe"
        warning_message = "Spending is healthy and within your planned budget."

    return BudgetSummary(
        trip_id=trip_id,
        currency=currency,
        trip_budget=trip_budget,
        total_estimated=total_estimated,
        total_actual=total_actual,
        remaining_budget=remaining_budget,
        budget_utilization=budget_utilization,
        estimated_utilization=estimated_utilization,
        is_over_budget=is_over_budget,
        warning_level=warning_level,
        warning_message=warning_message,
    )


async def get_trip_budget_summary(db: AsyncIOMotorDatabase, trip_doc: Dict[str, Any]) -> BudgetSummary:
    trip_id = str(trip_doc.get("id") or trip_doc.get("_id"))
    activities = await db.activities.find({"trip_id": trip_id}).to_list(length=2000)
    return build_budget_summary(
        trip_id=trip_id,
        trip_budget=float(trip_doc.get("budget") or 0.0),
        currency=str(trip_doc.get("currency") or "USD"),
        activities=activities,
    )


async def get_trip_budget_analytics(
    db: AsyncIOMotorDatabase,
    trip_doc: Dict[str, Any],
) -> BudgetAnalyticsResponse:
    trip_id = str(trip_doc.get("id") or trip_doc.get("_id"))
    activities = await db.activities.find({"trip_id": trip_id}).to_list(length=2000)
    days = await db.itinerary_days.find({"trip_id": trip_id}).sort("day_number", 1).to_list(length=365)

    summary = build_budget_summary(
        trip_id=trip_id,
        trip_budget=float(trip_doc.get("budget") or 0.0),
        currency=str(trip_doc.get("currency") or "USD"),
        activities=activities,
    )

    category_map: Dict[str, Dict[str, Any]] = {}
    day_totals: Dict[str, Dict[str, float]] = {}

    for act in activities:
        cat = str(act.get("expense_category") or "other").strip().lower() or "other"
        est = float(act.get("estimated_cost") or 0.0)
        act_cost = float(act.get("actual_cost") or 0.0)

        if cat not in category_map:
            category_map[cat] = {"estimated": 0.0, "actual": 0.0, "count": 0}
        category_map[cat]["estimated"] += est
        category_map[cat]["actual"] += act_cost
        category_map[cat]["count"] += 1

        day_id = str(act.get("day_id") or "")
        if day_id:
            if day_id not in day_totals:
                day_totals[day_id] = {"estimated": 0.0, "actual": 0.0}
            day_totals[day_id]["estimated"] += est
            day_totals[day_id]["actual"] += act_cost

    category_breakdown = [
        CategoryBreakdown(
            category=cat,
            estimated=round(vals["estimated"], 2),
            actual=round(vals["actual"], 2),
            variance=round(vals["actual"] - vals["estimated"], 2),
            activities_count=vals["count"],
        )
        for cat, vals in sorted(category_map.items(), key=lambda x: x[1]["actual"] + x[1]["estimated"], reverse=True)
    ]

    daily_expenses: List[DailyExpense] = []
    for day in days:
        day_id = str(day["_id"])
        totals = day_totals.get(day_id, {"estimated": 0.0, "actual": 0.0})
        day_num = int(day.get("day_number") or 1)
        daily_expenses.append(
            DailyExpense(
                day_id=day_id,
                day_number=day_num,
                date=day.get("date"),
                title=day.get("title") or f"Day {day_num}",
                estimated=round(totals["estimated"], 2),
                actual=round(totals["actual"], 2),
            )
        )

    return BudgetAnalyticsResponse(
        summary=summary,
        category_breakdown=category_breakdown,
        daily_expenses=daily_expenses,
    )


async def enrich_trip_response(db: AsyncIOMotorDatabase, trip_doc: Dict[str, Any]) -> Dict[str, Any]:
    trip = serialize_doc(trip_doc)
    trip_id = trip["id"]
    activities = await db.activities.find({"trip_id": trip_id}).to_list(length=2000)
    destinations_count = await db.destinations.count_documents({"trip_id": trip_id})
    days_count = await db.itinerary_days.count_documents({"trip_id": trip_id})
    summary = build_budget_summary(
        trip_id=trip_id,
        trip_budget=float(trip.get("budget") or 0.0),
        currency=str(trip.get("currency") or "USD"),
        activities=activities,
    )

    trip["status"] = compute_trip_status(trip)
    trip["destinations_count"] = destinations_count
    trip["days_count"] = days_count
    trip["total_estimated"] = summary.total_estimated
    trip["total_actual"] = summary.total_actual
    trip["remaining_budget"] = summary.remaining_budget
    trip["budget_utilization"] = summary.budget_utilization
    return trip


async def get_dashboard_summary(db: AsyncIOMotorDatabase, user_id: str) -> Dict[str, Any]:
    raw_trips = await db.trips.find({"user_id": user_id}).sort("created_at", -1).to_list(length=200)
    enriched_trips = [await enrich_trip_response(db, t) for t in raw_trips]

    total_trips = len(enriched_trips)
    upcoming_trips = sum(1 for t in enriched_trips if t["status"] in {"upcoming", "planning"})
    completed_trips = sum(1 for t in enriched_trips if t["status"] == "completed")
    ongoing_trips = sum(1 for t in enriched_trips if t["status"] == "ongoing")
    total_planned_budget = round(sum(float(t.get("budget") or 0.0) for t in enriched_trips), 2)
    total_actual_spending = round(sum(float(t.get("total_actual") or 0.0) for t in enriched_trips), 2)
    total_estimated_spending = round(sum(float(t.get("total_estimated") or 0.0) for t in enriched_trips), 2)

    trip_name_by_id = {t["id"]: t["name"] for t in enriched_trips}
    trip_currency_by_id = {t["id"]: t.get("currency", "USD") for t in enriched_trips}

    activities = await db.activities.find({"user_id": user_id}).sort("start_time", 1).to_list(length=50)
    days_raw = await db.itinerary_days.find({"user_id": user_id}).to_list(length=300)
    day_by_id = {str(d["_id"]): d for d in days_raw}

    upcoming_activities: List[Dict[str, Any]] = []
    for act in activities[:8]:
        act_s = serialize_doc(act)
        day_info = day_by_id.get(act_s.get("day_id", ""), {})
        upcoming_activities.append(
            {
                "id": act_s["id"],
                "trip_id": act_s["trip_id"],
                "trip_name": trip_name_by_id.get(act_s["trip_id"], "Trip"),
                "title": act_s["title"],
                "start_time": act_s["start_time"],
                "end_time": act_s["end_time"],
                "day_number": day_info.get("day_number", 1),
                "date": day_info.get("date"),
                "destination_name": act_s.get("destination_name", ""),
                "estimated_cost": act_s.get("estimated_cost", 0.0),
                "actual_cost": act_s.get("actual_cost", 0.0),
                "currency": act_s.get("currency") or trip_currency_by_id.get(act_s["trip_id"], "USD"),
            }
        )

    budget_chart_data = [
        {
            "name": t["name"][:18] + ("…" if len(t["name"]) > 18 else ""),
            "budget": t["budget"],
            "estimated": t["total_estimated"],
            "actual": t["total_actual"],
        }
        for t in enriched_trips[:6]
    ]

    return {
        "total_trips": total_trips,
        "upcoming_trips": upcoming_trips,
        "completed_trips": completed_trips,
        "ongoing_trips": ongoing_trips,
        "total_planned_budget": total_planned_budget,
        "total_actual_spending": total_actual_spending,
        "total_estimated_spending": total_estimated_spending,
        "recent_trips": enriched_trips[:6],
        "upcoming_activities": upcoming_activities,
        "budget_chart_data": budget_chart_data,
    }


async def get_global_analytics(db: AsyncIOMotorDatabase, user_id: str) -> Dict[str, Any]:
    raw_trips = await db.trips.find({"user_id": user_id}).sort("start_date", 1).to_list(length=200)
    enriched_trips = [await enrich_trip_response(db, t) for t in raw_trips]
    activities = await db.activities.find({"user_id": user_id}).to_list(length=5000)

    total_budget = round(sum(float(t.get("budget") or 0.0) for t in enriched_trips), 2)
    total_estimated = round(sum(float(a.get("estimated_cost") or 0.0) for a in activities), 2)
    total_actual = round(sum(float(a.get("actual_cost") or 0.0) for a in activities), 2)
    remaining_budget = round(total_budget - total_actual, 2)
    utilization = round((total_actual / total_budget) * 100.0, 2) if total_budget > 0 else 0.0

    cat_map: Dict[str, Dict[str, Any]] = {}
    for act in activities:
        cat = str(act.get("expense_category") or "other").lower()
        if cat not in cat_map:
            cat_map[cat] = {"estimated": 0.0, "actual": 0.0, "count": 0}
        cat_map[cat]["estimated"] += float(act.get("estimated_cost") or 0.0)
        cat_map[cat]["actual"] += float(act.get("actual_cost") or 0.0)
        cat_map[cat]["count"] += 1

    category_breakdown = [
        {
            "category": cat,
            "estimated": round(v["estimated"], 2),
            "actual": round(v["actual"], 2),
            "variance": round(v["actual"] - v["estimated"], 2),
            "activities_count": v["count"],
        }
        for cat, v in sorted(cat_map.items(), key=lambda x: x[1]["actual"] + x[1]["estimated"], reverse=True)
    ]

    trip_comparisons = [
        {
            "trip_id": t["id"],
            "name": t["name"],
            "currency": t["currency"],
            "budget": t["budget"],
            "estimated": t["total_estimated"],
            "actual": t["total_actual"],
            "utilization": t["budget_utilization"],
        }
        for t in enriched_trips
    ]

    return {
        "total_budget": total_budget,
        "total_estimated": total_estimated,
        "total_actual": total_actual,
        "remaining_budget": remaining_budget,
        "utilization": utilization,
        "category_breakdown": category_breakdown,
        "trip_comparisons": trip_comparisons,
    }
