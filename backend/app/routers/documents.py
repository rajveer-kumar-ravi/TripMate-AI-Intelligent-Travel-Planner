import uuid
from pathlib import Path
from typing import List, Optional

import aiofiles
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.database import get_database, serialize_doc, to_object_id
from app.middleware.auth import get_current_user, utcnow, verify_trip_ownership
from app.schemas.document import DocumentResponse

router = APIRouter(tags=["Documents"])

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".txt", ".doc", ".docx"}
ALLOWED_DOCUMENT_TYPES = {
    "flight_ticket",
    "hotel_reservation",
    "train_ticket",
    "bus_ticket",
    "identity_document",
    "other",
}


def _to_document_response(doc: dict, trip_names: dict | None = None) -> DocumentResponse:
    s = serialize_doc(doc)
    doc_id = s["id"]
    return DocumentResponse(
        id=doc_id,
        trip_id=s["trip_id"],
        user_id=s["user_id"],
        file_name=s["file_name"],
        original_name=s["original_name"],
        document_type=s.get("document_type", "other"),
        content_type=s.get("content_type", "application/octet-stream"),
        file_size=int(s.get("file_size", 0)),
        notes=s.get("notes", ""),
        is_demo=bool(s.get("is_demo", False)),
        uploaded_at=s["uploaded_at"],
        download_url=f"/api/documents/{doc_id}/download",
        trip_name=(trip_names or {}).get(s["trip_id"]),
    )


@router.get("/api/documents", response_model=List[DocumentResponse])
async def list_all_user_documents(
    trip_id: Optional[str] = Query(default=None),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    query = {"user_id": current_user["id"]}
    if trip_id:
        await verify_trip_ownership(db, trip_id, current_user["id"])
        query["trip_id"] = trip_id

    trips = await db.trips.find({"user_id": current_user["id"]}).to_list(length=200)
    trip_names = {str(t["_id"]): t.get("name", "Trip") for t in trips}

    docs = await db.documents.find(query).sort("uploaded_at", -1).to_list(length=500)
    return [_to_document_response(d, trip_names) for d in docs]


@router.get("/api/trips/{trip_id}/documents", response_model=List[DocumentResponse])
async def list_trip_documents(
    trip_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    trip = await verify_trip_ownership(db, trip_id, current_user["id"])
    docs = await db.documents.find({"trip_id": trip_id, "user_id": current_user["id"]}).sort("uploaded_at", -1).to_list(length=200)
    return [_to_document_response(d, {trip_id: trip.get("name")}) for d in docs]


@router.post(
    "/api/trips/{trip_id}/documents",
    response_model=DocumentResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    trip_id: str,
    file: UploadFile = File(...),
    document_type: str = Form(default="other"),
    notes: str = Form(default=""),
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    trip = await verify_trip_ownership(db, trip_id, current_user["id"])
    settings = get_settings()

    if not file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File name is required.")

    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    doc_type = document_type.strip().lower()
    if doc_type not in ALLOWED_DOCUMENT_TYPES:
        doc_type = "other"

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    safe_stem = "".join(c for c in Path(file.filename).stem if c.isalnum() or c in ("-", "_"))[:50] or "document"
    stored_name = f"{uuid.uuid4().hex[:12]}_{safe_stem}{ext}"
    user_dir = settings.upload_path / current_user["id"]
    user_dir.mkdir(parents=True, exist_ok=True)
    target_path = user_dir / stored_name

    async with aiofiles.open(target_path, "wb") as out_file:
        await out_file.write(content)

    now = utcnow()
    doc_record = {
        "trip_id": trip_id,
        "user_id": current_user["id"],
        "file_name": stored_name,
        "original_name": file.filename,
        "document_type": doc_type,
        "content_type": file.content_type or "application/octet-stream",
        "file_size": len(content),
        "file_path": str(target_path),
        "notes": notes.strip(),
        "is_demo": False,
        "uploaded_at": now,
    }
    res = await db.documents.insert_one(doc_record)
    created = await db.documents.find_one({"_id": res.inserted_id})
    return _to_document_response(created, {trip_id: trip.get("name")})


@router.get("/api/documents/{document_id}/download")
async def download_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    doc_oid = to_object_id(document_id, "document_id")
    doc = await db.documents.find_one({"_id": doc_oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    if str(doc.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to access this document")

    file_path = Path(doc.get("file_path", ""))
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found on server")

    return FileResponse(
        path=str(file_path),
        filename=doc.get("original_name") or doc.get("file_name"),
        media_type=doc.get("content_type") or "application/octet-stream",
    )


@router.delete("/api/documents/{document_id}", status_code=status.HTTP_200_OK)
async def delete_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_database),
):
    doc_oid = to_object_id(document_id, "document_id")
    doc = await db.documents.find_one({"_id": doc_oid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")
    if str(doc.get("user_id")) != current_user["id"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to delete this document")

    file_path = Path(doc.get("file_path", ""))
    if file_path.exists():
        try:
            file_path.unlink()
        except Exception:
            pass

    await db.documents.delete_one({"_id": doc_oid})
    return {"deleted": True, "document_id": document_id}
