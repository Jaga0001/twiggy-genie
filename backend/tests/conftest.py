import os

os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("JWT_SECRET", "test-only-secret-with-at-least-32-bytes")

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.pool import StaticPool

from app.models import Base, Session


@pytest.fixture(autouse=True)
def database():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")

    Session.configure(bind=engine)
    Base.metadata.create_all(engine)
    yield
    engine.dispose()

