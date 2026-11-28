# TripMate AI – Intelligent Travel Planner

**TripMate AI** is a full-stack SaaS travel planning platform combining interactive destination mapping, chronological day-by-day itinerary building, server-side Budget vs Actual tracking, a Travel Document Vault, and Gemini AI-powered travel assistance & itinerary optimization.

---

## Core Features

1. **Authentication & User Isolation**
   - JWT authentication (`PyJWT`) with `bcrypt` password hashing.
   - Strict user ownership enforcement across all trips, destinations, itinerary days, activities, documents, and chat sessions.
2. **Overview Dashboard & Budget Analytics**
   - Live metrics aggregated from MongoDB via FastAPI (`/api/dashboard` and `/api/analytics`).
   - Recharts visualizations for Planned Budget vs Estimated vs Actual Spending, Category Breakdown, and Daily Expense Trends.
3. **Trip Management (Full CRUD)**
   - Create, edit, and delete trips with dates, currency, travel preferences, companions, cover images, and automatic day generation.
   - Includes a one-click **Kashmir Valley Escape (Sample)** demo trip generator scoped strictly to the authenticated user.
4. **Destination Discovery & Interactive Map**
   - Place search via **Google Places API** when `GOOGLE_PLACES_API_KEY` is configured, with automatic **OpenStreetMap Nominatim** fallback (and an offline coordinate catalog fallback if external network access is unavailable). Never fabricates ratings.
   - Interactive map powered by **Google Maps JavaScript API** when `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` is set, or **OpenStreetMap / React Leaflet** fallback with category-coded pins, popups, automatic `fitBounds`, and bidirectional sync with destination cards.
5. **Chronological Daily Itinerary Timeline**
   - Expandable/collapsible day cards with chronological activity ordering, start/end times, destination linking, reordering, and per-activity estimated & actual costs.
6. **Server-Side Budget vs Actual Tracker**
   - Authoritative calculations (`total_estimated`, `total_actual`, `remaining_budget`, `budget_utilization`, safe zero-budget handling, and over-budget/caution warnings) computed on the FastAPI backend.
7. **AI Travel Assistant (Gemini API + Graceful Fallback)**
   - Context-aware conversational assistant backed by MongoDB chat history (`chat_sessions`, `chat_messages`).
   - Returns structured activity & destination suggestions with one-click **Add to Itinerary** / **Add Destination** actions without ever mutating an itinerary automatically.
8. **AI Itinerary Optimizer**
   - Analyzes coordinates using Haversine proximity, detects overlapping activity schedules, and previews an optimized day-wise plan. Requires explicit user confirmation (`confirmed=true`) before replacing the existing itinerary.
9. **Travel Document Vault**
   - Upload, categorize, download, and delete flight tickets, hotel reservations, train/bus passes, and identity documents with extension & file-size validation.

---

## Technology Stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS, Radix/shadcn-style UI, Lucide React, React Leaflet / Google Maps JS API, Recharts, Framer Motion, Sonner.
- **Backend:** Python 3.11, FastAPI, Pydantic v2, Motor (MongoDB async driver), PyJWT, bcrypt, httpx, `google-genai`.
- **Database:** MongoDB (`users`, `trips`, `destinations`, `itinerary_days`, `activities`, `documents`, `chat_sessions`, `chat_messages`), with optional `mongomock-motor` fallback for local dev/tests when a `mongod` daemon is unavailable.

---

## Project Architecture

```text
tripmate-ai/
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI entrypoint & lifespan hooks
│   │   ├── config.py             # Environment-based settings
│   │   ├── database.py           # Motor MongoDB client, indexes, ObjectId serialization
│   │   ├── middleware/auth.py    # JWT verification & trip ownership checks
│   │   ├── schemas/              # Pydantic request/response models
│   │   ├── routers/              # Modular API routers (auth, trips, destinations, itinerary, budget, ai, documents, places)
│   │   ├── services/             # Business logic (budget_service, places_service, ai_service, demo_service)
│   │   └── utils/security.py     # bcrypt & JWT helpers
│   ├── tests/                    # Pytest integration & business logic tests
│   ├── uploads/                  # Secure per-user document storage
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/                  # App Router pages (/, /login, /register, /trips, /trips/[tripId], /explore, /assistant, /documents, /analytics, /settings)
│   │   ├── components/           # UI primitives, AppShell, TripMap, ItineraryTimeline, TripBudgetPanel, AI panels, DocumentVault
│   │   ├── hooks/                # AuthProvider & useAuth
│   │   ├── lib/                  # Formatting & category utilities
│   │   ├── services/api.ts       # Typed REST client
│   │   └── types/                # TypeScript domain models
│   └── package.json
├── .env.example
└── README.md
```

---

## Setup & Installation

### 1. MongoDB Setup
Start a local MongoDB instance on `mongodb://localhost:27017` (via Homebrew `brew services start mongodb-community` or Docker `docker run -d -p 27017:27017 mongo:7`) or use a MongoDB Atlas connection string.

> If `mongod` is not running locally and `ALLOW_MONGOMOCK_FALLBACK=true` in `backend/.env`, the backend automatically starts with `mongomock-motor` in-memory emulation for immediate local testing.

### 2. Backend Setup
```bash
cd tripmate-ai/backend
cp .env.example .env
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend Setup
```bash
cd tripmate-ai/frontend
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables & External API Keys

### Backend (`backend/.env`)
| Variable | Description | Required |
|---|---|---|
| `MONGODB_URL` | MongoDB connection URI (default `mongodb://localhost:27017`) | Yes |
| `MONGODB_DB_NAME` | Database name (default `tripmate_ai`) | Yes |
| `JWT_SECRET_KEY` | Long random secret used to sign JWT tokens | Yes |
| `GEMINI_API_KEY` | Google AI Studio key for Gemini 2.5 Flash chat & optimizer (graceful fallback if empty) | Optional |
| `GOOGLE_PLACES_API_KEY` | Google Places API (New) key (falls back to OpenStreetMap Nominatim if empty) | Optional |
| `FRONTEND_ORIGINS` | Allowed CORS origins (`http://localhost:3000`) | Yes |

### Frontend (`frontend/.env.local`)
| Variable | Description | Required |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | FastAPI backend URL (default `http://localhost:8000`) | Yes |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Google Maps JS API key (uses React Leaflet + OpenStreetMap if empty) | Optional |

### Obtaining Optional External Keys
- **Gemini API:** Create a key at [Google AI Studio](https://aistudio.google.com/) and set `GEMINI_API_KEY` in `backend/.env`.
- **Google Maps & Places API:** Enable *Maps JavaScript API* and *Places API (New)* in [Google Cloud Console](https://console.cloud.google.com/), then configure `GOOGLE_PLACES_API_KEY` and `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.

---

## API Endpoint Reference

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/me`
- **Dashboard & Trips:** `GET /api/dashboard`, `GET /api/trips`, `POST /api/trips`, `POST /api/trips/demo`, `GET /api/trips/{trip_id}`, `PUT /api/trips/{trip_id}`, `DELETE /api/trips/{trip_id}`
- **Destinations:** `GET /api/trips/{trip_id}/destinations`, `POST /api/trips/{trip_id}/destinations`, `PUT /api/destinations/{destination_id}`, `DELETE /api/destinations/{destination_id}`
- **Itinerary:** `GET /api/trips/{trip_id}/itinerary`, `POST /api/trips/{trip_id}/days`, `PUT /api/days/{day_id}`, `DELETE /api/days/{day_id}`, `POST /api/days/{day_id}/activities`, `PUT /api/activities/{activity_id}`, `PUT /api/days/{day_id}/reorder`, `DELETE /api/activities/{activity_id}`
- **Budget & Analytics:** `GET /api/trips/{trip_id}/budget`, `GET /api/trips/{trip_id}/analytics`, `GET /api/analytics`
- **Places:** `GET /api/places/search?q=...`, `GET /api/places/{place_id}`
- **AI:** `GET /api/ai/sessions`, `POST /api/ai/chat`, `DELETE /api/ai/sessions/{session_id}`, `POST /api/ai/optimize-itinerary`, `POST /api/ai/optimize-itinerary/apply`
- **Documents:** `GET /api/documents`, `GET /api/trips/{trip_id}/documents`, `POST /api/trips/{trip_id}/documents`, `GET /api/documents/{document_id}/download`, `DELETE /api/documents/{document_id}`

---

## Deployment (Render + Vercel + MongoDB Atlas)

### 1. MongoDB Atlas (Database)
1. Create a free M0 cluster on [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow network access (`0.0.0.0/0` for Render dynamic IPs).
3. Copy your `mongodb+srv://...` connection string.

### 2. Backend on Render
1. In [Render](https://render.com/), create a **New +** -> **Blueprint** (to auto-read `render.yaml`) or **Web Service** and select this GitHub repository:
   - **Root Directory:** `backend`
   - **Runtime:** Python 3 (`runtime.txt` pins `python-3.11.11`)
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/api/health`
3. Set Environment Variables on Render:
   - `MONGODB_URL` = your MongoDB Atlas connection string
   - `MONGODB_DB_NAME` = `tripmate_ai`
   - `ALLOW_MONGOMOCK_FALLBACK` = `false`
   - `JWT_SECRET_KEY` = long random secret
   - `FRONTEND_ORIGINS` = `https://your-vercel-app.vercel.app`
   - `FRONTEND_ORIGIN_REGEX` = `https://.*\.vercel\.app`
   - Optional: `GEMINI_API_KEY`, `GOOGLE_PLACES_API_KEY`
4. Note: Render's free tier has an ephemeral filesystem, so uploaded files in `uploads/` reset on redeploy unless you attach a Render Persistent Disk mounted at `/opt/render/project/src/backend/uploads` (or configure `UPLOAD_DIR`).

### 3. Frontend on Vercel
1. In [Vercel](https://vercel.com/), click **Add New Project** and import this GitHub repository.
2. Set **Root Directory** to `frontend`.
3. Framework Preset is **Next.js** (`vercel.json` is already included).
4. Set Environment Variables on Vercel:
   - `NEXT_PUBLIC_API_URL` = `https://your-render-backend.onrender.com` (no trailing slash)
   - Optional: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
5. Deploy! Then copy your final `https://*.vercel.app` URL into `FRONTEND_ORIGINS` on Render if you want strict origin matching.

---

## Running Tests

### Backend Tests
```bash
cd tripmate-ai/backend
./.venv/bin/python -m pytest tests -v
```

### Frontend Production Build
```bash
cd tripmate-ai/frontend
npm run build
```

---

## UI Overview (Screenshots Tour)
- **Overview Dashboard:** Displays KPI stat cards, Budget vs Actual Recharts bar chart, upcoming activities, and recent trip cards.
- **Trip Details Workspace:** Features server-calculated budget header, interactive Leaflet/Google map with category markers, chronological timeline, AI Travel Assistant, AI Itinerary Optimizer preview, and Document Vault.
- **Budget Analytics & Document Vault:** Dedicated global analytics charts and cross-trip travel document management.
