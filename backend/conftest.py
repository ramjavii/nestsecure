# =============================================================================
# NESTSECURE - Configuración global de tests
# =============================================================================
"""
Fixtures compartidas por app/tests y tests/.

Ningún test debe encolar tareas reales en Celery: si hay un Redis escuchando en
localhost, las tareas (escaneos Nmap reales contra rangos de ejemplo como
192.168.1.0/24) quedarían en la cola y un worker las ejecutaría más tarde.
"""

from unittest.mock import patch
from uuid import uuid4

import pytest


class _FakeAsyncResult:
    """Resultado mínimo de apply_async para tests."""

    def __init__(self, task_id: str):
        self.id = task_id
        self.task_id = task_id
        self.state = "PENDING"
        self.status = "PENDING"
        self.result = None
        self.info = None

    def ready(self) -> bool:
        return False

    def successful(self) -> bool:
        return False

    def failed(self) -> bool:
        return False

    def get(self, *args, **kwargs):
        return None


@pytest.fixture(autouse=True)
def _no_real_celery_tasks():
    """Intercepta apply_async/delay/send_task para que nada llegue al broker."""
    from celery import Celery
    from celery.app.task import Task

    def fake_apply_async(self, args=None, kwargs=None, task_id=None, **options):
        return _FakeAsyncResult(task_id or str(uuid4()))

    def fake_send_task(self, name, args=None, kwargs=None, task_id=None, **options):
        return _FakeAsyncResult(task_id or str(uuid4()))

    with patch.object(Task, "apply_async", fake_apply_async), patch.object(
        Celery, "send_task", fake_send_task
    ):
        yield
