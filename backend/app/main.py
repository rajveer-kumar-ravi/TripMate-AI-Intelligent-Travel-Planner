from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import close_mongo_connection, connect_to_mongo, db_manager
from app.routers import ai, auth, budget, destinations, documents, itinerary, places, trips

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_to_mongo()
    yield
    await close_mongo_connection()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Intelligent Full-Stack Travel Planner API powered by FastAPI, MongoDB, and Gemini AI",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.FRONTEND_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(trips.router)
app.include_router(destinations.router)
app.include_router(itinerary.router)
app.include_router(budget.router)
app.include_router(ai.router)
app.include_router(documents.router)
app.include_router(places.router)


@app.get("/api/health", tags=["System"])
async def health_check():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "db_mode": db_manager.mode,
        "gemini_configured": bool(settings.GEMINI_API_KEY),
        "google_places_configured": bool(settings.GOOGLE_PLACES_API_KEY),
    }
