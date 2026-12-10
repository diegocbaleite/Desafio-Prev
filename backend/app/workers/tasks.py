from __future__ import annotations

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, select

from app.core.database import sessao
from app.models.chat import Conversa
from app.services import auditoria
from app.workers import fila
from app.workers.celery_app import celery

log = logging.getLogger("mtprev.tasks")


@celery.task(name="mtprev.processar", bind=True, max_retries=3, default_retry_delay=5)
def processar(self, tarefa_id: str) -> dict:
    try:
        return fila.executar(uuid.UUID(tarefa_id))
    except Exception as e:  # backoff exponencial; a tabela de tarefas registra tentativas
        raise self.retry(exc=e, countdown=5 * (2 ** self.request.retries)) from e


@celery.task(name="mtprev.retomar_tarefas")
def retomar_tarefas() -> list[str]:
    return fila.retomar()


@celery.task(name="mtprev.aplicar_retencao")
def aplicar_retencao() -> int:
    """Política de retenção: conversas expiradas são excluídas (mensagens em cascata)."""
    with sessao() as db:
        ids = db.scalars(select(Conversa.id).where(Conversa.expira_em < datetime.now(UTC))).all()
        if ids:
            db.execute(delete(Conversa).where(Conversa.id.in_(ids)))
            auditoria.registrar(db, "retencao.conversas_excluidas", "conversa", None, detalhes={"quantidade": len(ids)})
        return len(ids)


@celery.task(name="mtprev.robo_bancos", bind=True, max_retries=3, default_retry_delay=600)
def robo_bancos(self) -> dict:
    from app.services import robo_bancos as robo

    try:
        r = robo.atualizar()
    except Exception as e:  # API do BCB fora do ar: tenta de novo em 10, 20, 40 min
        raise self.retry(exc=e, countdown=600 * (2 ** self.request.retries)) from e
    return {"data_base": r["data_base"], "bancos": r["total_bancos"]}
