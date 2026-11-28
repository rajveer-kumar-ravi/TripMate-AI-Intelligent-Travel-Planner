from datetime import datetime
from typing import Optional

from pydantic import BaseModel


class DocumentResponse(BaseModel):
    id: str
    trip_id: str
    user_id: str
    file_name: str
    original_name: str
    document_type: str
    content_type: str
    file_size: int
    notes: str = ""
    is_demo: bool = False
    uploaded_at: datetime
    download_url: str
    trip_name: Optional[str] = None
