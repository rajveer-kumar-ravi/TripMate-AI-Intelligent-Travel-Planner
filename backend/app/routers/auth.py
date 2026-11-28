from fastapi import APIRouter, Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.database import get_database, serialize_doc, to_object_id
from app.middleware.auth import get_current_user, utcnow
from app.schemas.auth import TokenResponse, UserLogin, UserRegister, UserResponse, UserUpdate
from app.utils.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register_user(
    payload: UserRegister,
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    email_norm = payload.email.strip().lower()
    existing = await db.users.find_one({"email": email_norm})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    now = utcnow()
    user_doc = {
        "name": payload.name.strip(),
        "email": email_norm,
        "password_hash": hash_password(payload.password),
        "default_currency": payload.default_currency.upper(),
        "travel_preferences": payload.travel_preferences,
        "notifications_enabled": True,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.users.insert_one(user_doc)
    created = await db.users.find_one({"_id": res.inserted_id})
    user_out = serialize_doc(created)
    user_out.pop("password_hash", None)

    token = create_access_token(subject=user_out["id"], extra_claims={"email": email_norm})
    return TokenResponse(access_token=token, user=UserResponse(**user_out))


@router.post("/login", response_model=TokenResponse)
async def login_user(
    payload: UserLogin,
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    email_norm = payload.email.strip().lower()
    user_doc = await db.users.find_one({"email": email_norm})
    if not user_doc or not verify_password(payload.password, user_doc.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user_out = serialize_doc(user_doc)
    user_out.pop("password_hash", None)
    token = create_access_token(subject=user_out["id"], extra_claims={"email": email_norm})
    return TokenResponse(access_token=token, user=UserResponse(**user_out))


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserResponse(**current_user)


@router.put("/me", response_model=UserResponse)
async def update_me(
    payload: UserUpdate,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    updates = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if "default_currency" in updates:
        updates["default_currency"] = updates["default_currency"].upper()
    if updates:
        updates["updated_at"] = utcnow()
        await db.users.update_one(
            {"_id": to_object_id(current_user["id"], "user_id")},
            {"$set": updates},
        )
    refreshed = await db.users.find_one({"_id": to_object_id(current_user["id"], "user_id")})
    out = serialize_doc(refreshed)
    out.pop("password_hash", None)
    return UserResponse(**out)
