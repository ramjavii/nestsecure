# =============================================================================
# NESTSECURE - API de Vulnerabilidades
# =============================================================================
"""
Endpoints para gestión de vulnerabilidades.

Incluye:
- GET /vulnerabilities: Listar vulnerabilidades (paginado)
- GET /vulnerabilities/{id}: Obtener detalle de vulnerabilidad
- PUT /vulnerabilities/{id}: Actualizar estado, asignación o notas
- GET /vulnerabilities/{id}/cve: CVE asociado (desde el caché)
"""

import logging
import math
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, field_validator
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user, get_db
from app.models.cve_cache import CVECache
from app.models.user import User
from app.services.asset_risk import refresh_asset_risk
from app.models.vulnerability import Vulnerability, VulnerabilityStatus
from app.schemas.cve import CVERead

logger = logging.getLogger(__name__)
router = APIRouter()

VALID_STATUSES = {s.value for s in VulnerabilityStatus}
RESOLVED_STATUSES = {
    VulnerabilityStatus.FIXED.value,
    VulnerabilityStatus.FALSE_POSITIVE.value,
    VulnerabilityStatus.ACCEPTED_RISK.value,
}
SORTABLE_FIELDS = {
    "cvss_score": Vulnerability.cvss_score,
    "severity": Vulnerability.severity,
    "name": Vulnerability.name,
    "status": Vulnerability.status,
    "first_detected_at": Vulnerability.first_detected_at,
    "last_detected_at": Vulnerability.last_detected_at,
    "created_at": Vulnerability.created_at,
}
# Orden de severidad para ordenar de forma lógica (no alfabética)
SEVERITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}


# =============================================================================
# Schemas
# =============================================================================
class VulnerabilityAssetSummary(BaseModel):
    """Resumen del asset afectado."""
    id: str
    ip_address: str
    hostname: Optional[str] = None


class VulnerabilityScanSummary(BaseModel):
    """Resumen del scan que detectó la vulnerabilidad."""
    id: str
    name: str
    scan_type: str
    started_at: Optional[datetime] = None


class VulnerabilityResponse(BaseModel):
    """Respuesta de vulnerabilidad."""
    id: str
    name: str
    description: str
    severity: str
    status: str
    cvss_score: Optional[float]
    cvss_vector: Optional[str]
    cve_id: Optional[str]
    cwe_id: Optional[str]
    host: Optional[str]
    port: Optional[int]
    solution: Optional[str]
    references: List[str]
    exploit_available: bool
    evidence: Optional[str] = None
    asset_id: str
    scan_id: str
    service_id: Optional[str] = None
    assigned_to_id: Optional[str] = None
    resolution_notes: Optional[str] = None
    resolved_at: Optional[datetime] = None
    first_detected_at: datetime
    last_detected_at: datetime
    times_detected: int = 1
    created_at: datetime
    updated_at: datetime
    asset: Optional[VulnerabilityAssetSummary] = None
    scan: Optional[VulnerabilityScanSummary] = None


class VulnerabilityListResponse(BaseModel):
    """Respuesta paginada de vulnerabilidades."""
    items: List[VulnerabilityResponse]
    total: int
    page: int
    page_size: int
    pages: int


class VulnerabilityUpdate(BaseModel):
    """Payload para actualizar vulnerabilidad."""
    status: Optional[str] = None
    assigned_to_id: Optional[str] = None
    resolution_notes: Optional[str] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_STATUSES:
            raise ValueError(
                f"Estado inválido. Valores permitidos: {sorted(VALID_STATUSES)}"
            )
        return v


def _to_response(v: Vulnerability) -> VulnerabilityResponse:
    """Convierte el modelo ORM a la respuesta de la API."""
    asset = v.__dict__.get("asset")
    scan = v.__dict__.get("scan")
    return VulnerabilityResponse(
        id=str(v.id),
        name=v.name,
        description=v.description or "",
        severity=v.severity,
        status=v.status,
        cvss_score=v.cvss_score,
        cvss_vector=v.cvss_vector,
        cve_id=v.cve_id,
        cwe_id=v.cwe_id,
        host=v.host,
        port=v.port,
        solution=v.solution,
        references=v.references or [],
        exploit_available=v.exploit_available,
        evidence=v.evidence,
        asset_id=str(v.asset_id),
        scan_id=str(v.scan_id),
        service_id=str(v.service_id) if v.service_id else None,
        assigned_to_id=str(v.assigned_to_id) if v.assigned_to_id else None,
        resolution_notes=v.resolution_notes,
        resolved_at=v.resolved_at,
        first_detected_at=v.first_detected_at,
        last_detected_at=v.last_detected_at,
        times_detected=v.times_detected or 1,
        created_at=v.created_at,
        updated_at=v.updated_at,
        asset=VulnerabilityAssetSummary(
            id=str(asset.id),
            ip_address=str(asset.ip_address),
            hostname=asset.hostname,
        ) if asset is not None else None,
        scan=VulnerabilityScanSummary(
            id=str(scan.id),
            name=scan.name,
            scan_type=scan.scan_type,
            started_at=scan.started_at,
        ) if scan is not None else None,
    )


async def _get_org_vulnerability(
    db: AsyncSession, vuln_id: str, user: User
) -> Vulnerability:
    query = (
        select(Vulnerability)
        .options(selectinload(Vulnerability.asset), selectinload(Vulnerability.scan))
        .where(
            Vulnerability.id == vuln_id,
            Vulnerability.organization_id == user.organization_id,
        )
    )
    result = await db.execute(query)
    vuln = result.scalar_one_or_none()
    if not vuln:
        raise HTTPException(status_code=404, detail="Vulnerability not found")
    return vuln


# =============================================================================
# Endpoints
# =============================================================================
@router.get(
    "",
    response_model=VulnerabilityListResponse,
    summary="Listar vulnerabilidades",
)
async def list_vulnerabilities(
    severity: Optional[str] = Query(None, description="Filtrar por severidad"),
    status: Optional[str] = Query(None, description="Filtrar por estado"),
    search: Optional[str] = Query(None, description="Buscar por nombre o CVE"),
    asset_id: Optional[str] = Query(None, description="Filtrar por asset"),
    sort_by: str = Query("cvss_score", description="Campo para ordenar"),
    sort_order: str = Query("desc", description="Orden: asc o desc"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    deduplicate: bool = Query(True, description="Deduplicar vulnerabilidades por nombre"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Listar vulnerabilidades de la organización.

    Soporta filtros por severidad, estado, asset y búsqueda por texto.
    Por defecto deduplica las vulnerabilidades por nombre (se queda con la
    primera según el orden pedido).
    """
    query = (
        select(Vulnerability)
        .options(selectinload(Vulnerability.asset), selectinload(Vulnerability.scan))
        .where(Vulnerability.organization_id == current_user.organization_id)
    )

    if severity:
        query = query.where(Vulnerability.severity == severity)
    if status:
        query = query.where(Vulnerability.status == status)
    if asset_id:
        query = query.where(Vulnerability.asset_id == asset_id)
    if search:
        search_filter = f"%{search}%"
        query = query.where(
            (Vulnerability.name.ilike(search_filter))
            | (Vulnerability.cve_id.ilike(search_filter))
            | (Vulnerability.description.ilike(search_filter))
            | (Vulnerability.host.ilike(search_filter))
        )

    order_column = SORTABLE_FIELDS.get(sort_by, Vulnerability.cvss_score)
    if sort_by != "severity":
        primary = order_column if sort_order == "asc" else desc(order_column).nulls_last()
        query = query.order_by(primary, Vulnerability.created_at.desc())

    result = await db.execute(query)
    vulns = list(result.scalars().all())

    if sort_by == "severity":
        vulns.sort(
            key=lambda v: SEVERITY_RANK.get(v.severity, 99),
            reverse=(sort_order == "asc"),
        )

    if deduplicate:
        seen_names: set[str] = set()
        unique_vulns = []
        for v in vulns:
            if v.name not in seen_names:
                seen_names.add(v.name)
                unique_vulns.append(v)
        vulns = unique_vulns

    total = len(vulns)
    offset = (page - 1) * page_size

    return VulnerabilityListResponse(
        items=[_to_response(v) for v in vulns[offset:offset + page_size]],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, math.ceil(total / page_size)),
    )


@router.get(
    "/{vuln_id}",
    response_model=VulnerabilityResponse,
    summary="Obtener vulnerabilidad",
)
async def get_vulnerability(
    vuln_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Obtener detalle de una vulnerabilidad."""
    vuln = await _get_org_vulnerability(db, vuln_id, current_user)
    return _to_response(vuln)


@router.get(
    "/{vuln_id}/cve",
    response_model=Optional[CVERead],
    summary="CVE asociado a la vulnerabilidad",
)
async def get_vulnerability_cve(
    vuln_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Devuelve el CVE del caché asociado a la vulnerabilidad, o null."""
    vuln = await _get_org_vulnerability(db, vuln_id, current_user)
    if not vuln.cve_id:
        return None
    result = await db.execute(
        select(CVECache).where(CVECache.cve_id == vuln.cve_id.upper())
    )
    cve = result.scalar_one_or_none()
    return CVERead.model_validate(cve) if cve else None


@router.put(
    "/{vuln_id}",
    response_model=VulnerabilityResponse,
    summary="Actualizar vulnerabilidad",
)
async def update_vulnerability(
    vuln_id: str,
    payload: VulnerabilityUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Actualizar estado, asignación o notas de una vulnerabilidad."""
    vuln = await _get_org_vulnerability(db, vuln_id, current_user)

    status_changed = bool(payload.status and payload.status != vuln.status)
    if status_changed:
        vuln.status = payload.status
        if payload.status in RESOLVED_STATUSES:
            vuln.resolved_at = datetime.now(timezone.utc)
            vuln.resolved_by_id = current_user.id
        else:
            vuln.resolved_at = None
            vuln.resolved_by_id = None

    if payload.assigned_to_id is not None:
        vuln.assigned_to_id = payload.assigned_to_id or None

    if payload.resolution_notes is not None:
        vuln.resolution_notes = payload.resolution_notes

    if status_changed:
        await refresh_asset_risk(db, [vuln.asset_id])

    await db.commit()
    vuln = await _get_org_vulnerability(db, vuln_id, current_user)
    return _to_response(vuln)
