import os
from uuid import uuid4

os.environ.setdefault("MODEL_PROVIDER", "ollama")
os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("JWT_SECRET", "test-only-secret-with-at-least-32-bytes")

import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.pool import StaticPool
from sqlalchemy.schema import CreateSchema, DropSchema

from app.models import Base, Session


@pytest.fixture(autouse=True)
def database():
    if os.getenv("TWIGGY_TEST_POSTGRES") == "1":
        engine = create_engine(os.environ["DATABASE_URL"])
        assert engine.dialect.name == "postgresql"
        schema = "test_" + uuid4().hex
        with engine.begin() as connection:
            connection.execute(CreateSchema(schema))
        bind = engine.execution_options(schema_translate_map={None: schema})
        Session.configure(bind=bind)
        try:
            Base.metadata.create_all(bind)
            yield
        finally:
            with engine.begin() as connection:
                connection.execute(DropSchema(schema, cascade=True))
            engine.dispose()
        return
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")

    Session.configure(bind=engine)
    Base.metadata.create_all(engine)
    yield
    engine.dispose()
