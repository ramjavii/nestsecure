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


def test_refresh_asset_risk_counts_only_active(sync_db):
    from app.models.asset import Asset
    from app.models.vulnerability import Vulnerability
    from app.services.asset_risk import refresh_asset_risk_sync

    org = Organization(name="Org2", slug="org2", max_assets=10, is_active=True, settings={})
    sync_db.add(org)
    sync_db.flush()
    asset = Asset(organization_id=org.id, ip_address="10.0.0.5", criticality="high")
    sync_db.add(asset)
    scan = _scan(org.id, "completed", datetime.now(timezone.utc))
    sync_db.add(scan)
    sync_db.flush()
    for sev, status in [("critical", "open"), ("high", "in_progress"), ("high", "fixed"), ("low", "open")]:
        sync_db.add(Vulnerability(
            organization_id=org.id, asset_id=asset.id, scan_id=scan.id, name=f"{sev}-{status}", description="d",
            severity=sev, status=status,
        ))
    sync_db.commit()

    refresh_asset_risk_sync(sync_db, [asset.id])
    sync_db.commit()
    sync_db.refresh(asset)

    assert asset.vuln_critical_count == 1
    assert asset.vuln_high_count == 1
    assert asset.vuln_low_count == 1
    assert asset.risk_score > 0
