import os

# Never pick up the developer's database or paid providers from backend/.env.
os.environ |= {"DATABASE_URL": "", "ASR_ENABLED": "fake", "LLM_ENABLED": "fake"}

import pytest
from fastapi.testclient import TestClient

from app.main import create_app

pytest_plugins = ["tests.db"]


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())
