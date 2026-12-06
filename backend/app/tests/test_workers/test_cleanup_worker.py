"""Tests para el reaper de scans atascados (cleanup.stale_scans)."""

from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db.base import Base
from app.models.organization import Organization
from app.models.scan import Scan, ScanStatus
from app.workers.cleanup_worker import reap_stale_scans


@pytest.fixture
def sync_db():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def _scan(org_id, status, created_at, started_at=None, name="s"):
    return Scan(
        organization_id=org_id,
        name=name,
        scan_type="discovery",
        targets=["127.0.0.1"],
        status=status,
        created_at=created_at,
        started_at=started_at,
    )


def test_reaps_only_stale_scans(sync_db):
    now = datetime(2026, 1, 1, 12, 0, tzinfo=timezone.utc)
    org = Organization(name="Org", slug="org", max_assets=10, is_active=True, settings={})
    sync_db.add(org)
    sync_db.flush()

    old_running = _scan(org.id, ScanStatus.RUNNING.value, now - timedelta(hours=5),
                        started_at=now - timedelta(hours=3), name="old-running")
    fresh_running = _scan(org.id, ScanStatus.RUNNING.value, now - timedelta(minutes=20),
                          started_at=now - timedelta(minutes=10), name="fresh-running")
    old_queued = _scan(org.id, ScanStatus.QUEUED.value, now - timedelta(hours=7), name="old-queued")
    fresh_pending = _scan(org.id, ScanStatus.PENDING.value, now - timedelta(hours=1), name="fresh-pending")
    done = _scan(org.id, ScanStatus.COMPLETED.value, now - timedelta(days=3), name="done")
    sync_db.add_all([old_running, fresh_running, old_queued, fresh_pending, done])
    sync_db.commit()

    reaped = reap_stale_scans(sync_db, now=now)

    assert set(reaped) == {str(old_running.id), str(old_queued.id)}
    for scan in (old_running, old_queued):
        sync_db.refresh(scan)
        assert scan.status == ScanStatus.FAILED.value
        assert scan.error_message
    for scan, expected in ((fresh_running, "running"), (fresh_pending, "pending"), (done, "completed")):
        sync_db.refresh(scan)
        assert scan.status == expected


def test_nothing_to_reap(sync_db):
    assert reap_stale_scans(sync_db) == []
