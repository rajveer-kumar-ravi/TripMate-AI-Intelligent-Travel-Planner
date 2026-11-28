from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.services.budget_service import enrich_trip_response


async def create_kashmir_demo_trip(
    db: AsyncIOMotorDatabase,
    user_id: str,
    upload_path: Path,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    start_dt = (now + timedelta(days=14)).date()
    end_dt = start_dt + timedelta(days=3)

    trip_doc = {
        "user_id": user_id,
        "name": "Kashmir Valley Escape (Sample)",
        "description": (
            "A curated 4-day alpine escape across Srinagar's Dal Lake, Gulmarg meadows, "
            "Pahalgam's Lidder Valley, and Sonamarg glaciers. Clearly marked as sample demo data."
        ),
        "start_date": start_dt.isoformat(),
        "end_date": end_dt.isoformat(),
        "budget": 1200.0,
        "currency": "USD",
        "preferences": ["Nature", "Culture", "Scenic Drives", "Local Cuisine"],
        "companions": ["Solo / Partner"],
        "cover_image": "https://images.unsplash.com/photo-1595815771614-ade9d652a65d?auto=format&fit=crop&w=1200&q=80",
        "primary_location": "Srinagar, Kashmir",
        "status": "upcoming",
        "is_demo": True,
        "created_at": now,
        "updated_at": now,
    }
    trip_res = await db.trips.insert_one(trip_doc)
    trip_id = str(trip_res.inserted_id)

    sample_destinations = [
        {
            "trip_id": trip_id,
            "user_id": user_id,
            "name": "Dal Lake",
            "address": "Dal Lake, Srinagar, Jammu and Kashmir 190001, India",
            "latitude": 34.1106,
            "longitude": 74.8683,
            "category": "nature",
            "rating": None,
            "user_rating": 5.0,
            "notes": "Book wooden Shikara at sunset and stay on a heritage cedar houseboat.",
            "estimated_expense": 160.0,
            "photo_url": "https://images.unsplash.com/photo-1595815771614-ade9d652a65d?auto=format&fit=crop&w=800&q=80",
            "external_place_id": "offline_dal_lake",
            "source": "demo_seed",
            "created_at": now,
            "updated_at": now,
        },
        {
            "trip_id": trip_id,
            "user_id": user_id,
            "name": "Gulmarg Gondola",
            "address": "Gulmarg, Baramulla, Jammu and Kashmir 193403, India",
            "latitude": 34.0484,
            "longitude": 74.3805,
            "category": "adventure",
            "rating": None,
            "user_rating": 4.8,
            "notes": "Pre-book Phase 1 & Phase 2 gondola passes online before morning departure.",
            "estimated_expense": 95.0,
            "photo_url": "",
            "external_place_id": "offline_gulmarg",
            "source": "demo_seed",
            "created_at": now,
            "updated_at": now,
        },
        {
            "trip_id": trip_id,
            "user_id": user_id,
            "name": "Pahalgam Valley",
            "address": "Pahalgam, Anantnag, Jammu and Kashmir 192126, India",
            "latitude": 34.0161,
            "longitude": 75.3150,
            "category": "nature",
            "rating": None,
            "user_rating": 4.9,
            "notes": "Visit Betaab Valley and walk along the Lidder River pine trails.",
            "estimated_expense": 110.0,
            "photo_url": "",
            "external_place_id": "offline_pahalgam",
            "source": "demo_seed",
            "created_at": now,
            "updated_at": now,
        },
        {
            "trip_id": trip_id,
            "user_id": user_id,
            "name": "Sonamarg Thajiwas Glacier",
            "address": "Sonamarg, Ganderbal, Jammu and Kashmir 191203, India",
            "latitude": 34.2996,
            "longitude": 75.2932,
            "category": "nature",
            "rating": None,
            "user_rating": 4.7,
            "notes": "Meadow of Gold — bring waterproof boots and warm fleece.",
            "estimated_expense": 100.0,
            "photo_url": "",
            "external_place_id": "offline_sonamarg",
            "source": "demo_seed",
            "created_at": now,
            "updated_at": now,
        },
        {
            "trip_id": trip_id,
            "user_id": user_id,
            "name": "Nishat Bagh Mughal Garden",
            "address": "Boulevard Rd, Nishat, Srinagar, Jammu and Kashmir 191121, India",
            "latitude": 34.1246,
            "longitude": 74.8801,
            "category": "landmark",
            "rating": None,
            "user_rating": 4.6,
            "notes": "Terraced Mughal garden facing Dal Lake with Zabarwan mountains behind.",
            "estimated_expense": 20.0,
            "photo_url": "",
            "external_place_id": "offline_nishat_bagh",
            "source": "demo_seed",
            "created_at": now,
            "updated_at": now,
        },
    ]

    dest_insert = await db.destinations.insert_many(sample_destinations)
    dest_ids = [str(oid) for oid in dest_insert.inserted_ids]

    day_specs = [
        (1, start_dt.isoformat(), "Arrival in Srinagar & Dal Lake Houseboat"),
        (2, (start_dt + timedelta(days=1)).isoformat(), "Gulmarg Gondola & Alpine Meadows"),
        (3, (start_dt + timedelta(days=2)).isoformat(), "Pahalgam & Betaab Valley Excursion"),
        (4, (start_dt + timedelta(days=3)).isoformat(), "Sonamarg Glacier & Farewell Wazwan"),
    ]

    day_ids: Dict[int, str] = {}
    for d_num, d_date, d_title in day_specs:
        d_res = await db.itinerary_days.insert_one(
            {
                "trip_id": trip_id,
                "user_id": user_id,
                "day_number": d_num,
                "date": d_date,
                "title": d_title,
                "notes": "",
                "created_at": now,
                "updated_at": now,
            }
        )
        day_ids[d_num] = str(d_res.inserted_id)

    sample_activities = [
        (1, 0, "Houseboat Check-in at Dal Lake", "Settle into a traditional carved walnut-wood houseboat.", "12:00", "13:30", dest_ids[0], "Dal Lake", 140.0, 145.0, "accommodation"),
        (1, 1, "Nishat Bagh Mughal Garden Walk", "Explore terraced fountains and Zabarwan mountain views.", "14:30", "16:30", dest_ids[4], "Nishat Bagh Mughal Garden", 20.0, 18.0, "activities"),
        (1, 2, "Sunset Shikara Ride on Dal Lake", "1.5-hour boat ride past Char Chinar and floating markets.", "17:00", "18:30", dest_ids[0], "Dal Lake", 25.0, 22.0, "activities"),
        (2, 0, "Private Cab Transfer to Gulmarg", "Scenic morning drive through Tangmarg pine forests.", "08:00", "10:00", dest_ids[1], "Gulmarg Gondola", 65.0, 70.0, "transport"),
        (2, 1, "Gulmarg Gondola Phase 1 & 2", "Cable car ascent to Kongdoori and Apharwat Ridge.", "10:30", "14:00", dest_ids[1], "Gulmarg Gondola", 55.0, 55.0, "activities"),
        (2, 2, "Hot Kashmiri Kahwa & Lunch", "Warm regional lunch overlooking the snow meadow.", "14:15", "15:30", dest_ids[1], "Gulmarg Gondola", 30.0, 28.0, "food"),
        (3, 0, "Drive to Pahalgam via Pampore Saffron Fields", "Stop at Avantipura ruins en route to Lidder Valley.", "08:30", "11:00", dest_ids[2], "Pahalgam Valley", 75.0, 75.0, "transport"),
        (3, 1, "Betaab Valley & Lidder River Picnic", "Walk across wooden bridges and cedar groves.", "11:30", "15:00", dest_ids[2], "Pahalgam Valley", 40.0, 35.0, "activities"),
        (4, 0, "Sonamarg Thajiwas Glacier Day Trip", "Morning excursion along the Sindh River valley.", "08:00", "14:30", dest_ids[3], "Sonamarg Thajiwas Glacier", 110.0, 0.0, "transport"),
        (4, 1, "Farewell Kashmiri Wazwan Dinner", "Traditional multi-course feast at Ahdoos / Residency Rd.", "19:00", "21:00", dest_ids[0], "Dal Lake", 45.0, 0.0, "food"),
    ]

    act_docs = []
    for d_num, order, title, desc, st, et, dest_id, dest_name, est, act, cat in sample_activities:
        act_docs.append(
            {
                "trip_id": trip_id,
                "day_id": day_ids[d_num],
                "user_id": user_id,
                "title": title,
                "description": desc,
                "start_time": st,
                "end_time": et,
                "destination_id": dest_id,
                "destination_name": dest_name,
                "estimated_cost": est,
                "actual_cost": act,
                "expense_category": cat,
                "currency": "USD",
                "notes": "",
                "order": order,
                "created_at": now,
                "updated_at": now,
            }
        )
    await db.activities.insert_many(act_docs)

    # Create a real sample travel voucher file in uploads/
    user_upload_dir = upload_path / user_id
    user_upload_dir.mkdir(parents=True, exist_ok=True)
    sample_file_name = f"demo_{trip_id}_houseboat_voucher.txt"
    sample_file_path = user_upload_dir / sample_file_name
    sample_content = (
        "TRIPMATE AI - SAMPLE TRAVEL VOUCHER (DEMO DATA)\n"
        "================================================\n"
        "Property: Heritage Cedar Houseboat, Dal Lake Ghat No. 7, Srinagar\n"
        f"Check-in: {start_dt.isoformat()} | Check-out: {(start_dt + timedelta(days=1)).isoformat()}\n"
        "Reference: DEMO-KASHMIR-2026\n"
        "Note: This is sample demonstration metadata generated for your account.\n"
    )
    sample_file_path.write_text(sample_content, encoding="utf-8")

    await db.documents.insert_one(
        {
            "trip_id": trip_id,
            "user_id": user_id,
            "file_name": sample_file_name,
            "original_name": "Dal_Lake_Houseboat_Voucher_Sample.txt",
            "document_type": "hotel_reservation",
            "content_type": "text/plain",
            "file_size": len(sample_content.encode("utf-8")),
            "file_path": str(sample_file_path),
            "notes": "Sample demo hotel reservation voucher",
            "is_demo": True,
            "uploaded_at": now,
        }
    )

    inserted_trip = await db.trips.find_one({"_id": trip_res.inserted_id})
    return await enrich_trip_response(db, inserted_trip)
