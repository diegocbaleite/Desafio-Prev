from __future__ import annotations

from celery import Celery

from app.core.config import get_settings

s = get_settings()
celery = Celery("mtprev", broker=s.redis_url, backend=s.redis_url, include=["app.workers.tasks"])
celery.conf.update(
    task_acks_late=True,  # a tarefa só é confirmada após concluir → reentrega se o worker cair
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    task_time_limit=900,
    task_soft_time_limit=840,
    timezone="America/Cuiaba",
    task_always_eager=s.celery_eager,
    broker_connection_retry_on_startup=True,
    beat_schedule={
        "retomar-tarefas": {"task": "mtprev.retomar_tarefas", "schedule": 60.0},
        "aplicar-retencao": {"task": "mtprev.aplicar_retencao", "schedule": 3600.0},
    },
)
app = celery
