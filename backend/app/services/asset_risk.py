"""
Recalculo de contadores de vulnerabilidades y risk_score de assets.

Los assets guardan contadores denormalizados (vuln_*_count) y un risk_score.
Estas funciones los recalculan a partir de las vulnerabilidades activas, y se
llaman al terminar un escaneo y al cambiar el estado de una vulnerabilidad.
"""

from collections.abc import Iterable

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.models.asset import Asset
from app.models.vulnerability import Vulnerability, VulnerabilityStatus
from app.services.risk_calculator import RiskCalculator

ACTIVE_STATUSES = (
    VulnerabilityStatus.OPEN.value,
    VulnerabilityStatus.ACKNOWLEDGED.value,
    VulnerabilityStatus.IN_PROGRESS.value,
)
_SEVERITIES = ("critical", "high", "medium", "low")


def _counts_query(asset_ids: list[str]):
    return (
        select(Vulnerability.asset_id, Vulnerability.severity, func.count())
        .where(
            Vulnerability.asset_id.in_(asset_ids),
            Vulnerability.status.in_(ACTIVE_STATUSES),
        )
        .group_by(Vulnerability.asset_id, Vulnerability.severity)
    )


def _apply(assets: Iterable[Asset], rows) -> None:
    counts: dict[str, dict[str, int]] = {}
    for asset_id, severity, count in rows:
        sev = str(getattr(severity, "value", severity)).lower()
        counts.setdefault(str(asset_id), {})[sev] = count

    for asset in assets:
        c = counts.get(str(asset.id), {})
        vuln_counts = {sev: c.get(sev, 0) for sev in _SEVERITIES}
        asset.vuln_critical_count = vuln_counts["critical"]
        asset.vuln_high_count = vuln_counts["high"]
        asset.vuln_medium_count = vuln_counts["medium"]
        asset.vuln_low_count = vuln_counts["low"]
        asset.risk_score = RiskCalculator.calculate_asset_risk(
            vuln_counts=vuln_counts,
            asset_criticality=asset.criticality or "medium",
        )["risk_score"]


def refresh_asset_risk_sync(db: Session, asset_ids: Iterable[str]) -> None:
    """Recalcula contadores y risk_score (sesión síncrona, workers Celery)."""
    ids = list({str(a) for a in asset_ids if a})
    if not ids:
        return
    db.flush()
    assets = db.execute(select(Asset).where(Asset.id.in_(ids))).scalars().all()
    _apply(assets, db.execute(_counts_query(ids)).all())


def refresh_scan_assets_sync(db: Session, scan) -> None:
    """Recalcula los assets tocados por un scan (por target o por vulnerabilidad)."""
    db.flush()
    ids = set(
        db.execute(
            select(Vulnerability.asset_id).where(Vulnerability.scan_id == scan.id)
        ).scalars().all()
    )
    targets = [t for t in (scan.targets or []) if t and "/" not in t]
    if targets:
        ids.update(
            db.execute(
                select(Asset.id).where(
                    Asset.organization_id == scan.organization_id,
                    Asset.ip_address.in_(targets),
                )
            ).scalars().all()
        )
    refresh_asset_risk_sync(db, ids)


async def refresh_asset_risk(db: AsyncSession, asset_ids: Iterable[str]) -> None:
    """Recalcula contadores y risk_score (sesión async, API)."""
    ids = list({str(a) for a in asset_ids if a})
    if not ids:
        return
    await db.flush()
    assets = (await db.execute(select(Asset).where(Asset.id.in_(ids)))).scalars().all()
    rows = (await db.execute(_counts_query(ids))).all()
    _apply(assets, rows)
