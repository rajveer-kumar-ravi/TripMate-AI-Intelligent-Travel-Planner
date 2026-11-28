import shutil
from pathlib import Path

import pytest
import pytest_asyncio
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.config import get_settings
from app.database import db_manager, ensure_indexes
from app.main import app


@pytest_asyncio.fixture(autouse=True)
async def isolated_test_db(tmp_path: Path):
    mock_client = AsyncMongoMockClient()
    db_manager.client = mock_client
    db_manager.db = mock_client["tripmate_ai_test"]
    db_manager.mode = "mongomock"
    await ensure_indexes(db_manager.db)

    settings = get_settings()
    orig_upload_dir = settings.UPLOAD_DIR
    settings.UPLOAD_DIR = str(tmp_path / "uploads")

    yield db_manager.db

    settings.UPLOAD_DIR = orig_upload_dir
    shutil.rmtree(tmp_path / "uploads", ignore_errors=True)


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c
