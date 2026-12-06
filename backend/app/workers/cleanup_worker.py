# =============================================================================
# NESTSECURE - Cleanup Worker
# =============================================================================
"""
Worker para tareas de limpieza y mantenimiento.
"""

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.scan import Scan, ScanStatus
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)

# Un scan RUNNING no puede durar más que task_time_limit (1h) en Celery;
# damos margen antes de considerarlo huérfano.
STALE_RUNNING_MINUTES = 90
# Un scan PENDING/QUEUED que nunca arrancó (worker caído, cola equivocada...).
STALE_QUEUED_MINUTES = 360


def _as_aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def reap_stale_scans(
    db: Session,
    now: datetime | None = None,
    running_minutes: int = STALE_RUNNING_MINUTES,
    queued_minutes: int = STALE_QUEUED_MINUTES,
) -> list[str]:
    """
    Marca como FAILED los scans que quedaron colgados en running/queued/pending.

    Returns:
        Lista de IDs de scans marcados como fallidos.
    """
    now = now or datetime.now(timezone.utc)
    running_cutoff = now - timedelta(minutes=running_minutes)
    queued_cutoff = now - timedelta(minutes=queued_minutes)

    candidates = db.execute(
        select(Scan).where(
            or_(
                Scan.status == ScanStatus.RUNNING.value,
                Scan.status == ScanStatus.QUEUED.value,
                Scan.status == ScanStatus.PENDING.value,
            )
        )
    ).scalars().all()

    reaped: list[str] = []
    for scan in candidates:
        if scan.status == ScanStatus.RUNNING.value:
            reference = _as_aware(scan.started_at) or _as_aware(scan.created_at)
            if reference is None or reference > running_cutoff:
                continue
            reason = f"El escaneo superó {running_minutes} minutos en ejecución sin finalizar"
        else:
            reference = _as_aware(scan.created_at)
            if reference is None or reference > queued_cutoff:
                continue
            reason = f"El escaneo no se inició en {queued_minutes} minutos (worker no disponible)"

        scan.status = ScanStatus.FAILED.value
        scan.completed_at = now
        scan.error_message = reason
        reaped.append(str(scan.id))

    if reaped:
        db.commit()
        logger.warning("Scans colgados marcados como fallidos: %s", reaped)
    return reaped


@celery_app.task(bind=True, name="cleanup.stale_scans")
def cleanup_stale_scans(self):
    """Marca como fallidos los scans atascados en running/queued."""
    db = SessionLocal()
    try:
        reaped = reap_stale_scans(db)
        return {"status": "ok", "reaped": len(reaped), "scan_ids": reaped}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@celery_app.task(bind=True, name="cleanup.old_scans")
def cleanup_old_scans(self, days_old: int = 90):
    """
    Limpia scans antiguos de la base de datos.
    
    Args:
        days_old: Eliminar scans más antiguos que estos días
    
    Returns:
        dict con número de registros eliminados
    """
    # TODO: Implementar
    return {
        "status": "not_implemented",
        "days_old": days_old,
        "message": "Cleanup will be implemented later"
    }


@celery_app.task(bind=True, name="cleanup.refresh_asset_risk")
def refresh_all_asset_risk(self):
    """Recalcula contadores de vulnerabilidades y risk_score de todos los assets."""
    from app.models.asset import Asset
    from app.services.asset_risk import refresh_asset_risk_sync

    db = SessionLocal()
    try:
        ids = db.execute(select(Asset.id)).scalars().all()
        for start in range(0, len(ids), 500):
            refresh_asset_risk_sync(db, ids[start:start + 500])
        db.commit()
        return {"status": "ok", "assets": len(ids)}
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@celery_app.task(bind=True, name="cleanup.expired_tokens")
def cleanup_expired_tokens(self):
    """
    Limpia tokens expirados de la base de datos.
    
    Returns:
        dict con número de tokens eliminados
    """
    # TODO: Implementar
    return {
        "status": "not_implemented",
        "message": "Token cleanup will be implemented later"
    }


@celery_app.task(bind=True, name="cleanup.temp_files")
def cleanup_temp_files(self):
    """
    Limpia archivos temporales del sistema.
    
    Returns:
        dict con espacio liberado
    """
    # TODO: Implementar
    return {
        "status": "not_implemented",
        "message": "Temp file cleanup will be implemented later"
    }