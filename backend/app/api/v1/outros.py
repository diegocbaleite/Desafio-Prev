"""Rotas de serviços, simulação, chat, revisão individual, notificações e saúde."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile
from sqlalchemy import select, text, update
from sqlalchemy.orm import Session

from app.agents import previa_chat
from app.api.deps import ator_atual, exigir, ip_cliente
from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import ArquivoInvalido, ErroAplicacao, NaoEncontrado
from app.models.chat import Conversa, Mensagem
from app.models.operacional import Notificacao, Servico
from app.processors import validacao
from app.rules import catalogo
from app.rules.aposentadoria import EntradaSimulacao, simular
from app.schemas.comum import (
    ConversaOut,
    DecisaoIn,
    EdicaoMinutaIn,
    MensagemIn,
    MensagemOut,
    MensagemPublicaIn,
    Pagina,
    RespostaChatPublicaOut,
    ServicoOut,
    SolicitacaoResumo,
    TrocaOut,
)
from app.security import ratelimit
from app.security.contexto import Ator
from app.security.rbac import P
from app.services import auditoria
from app.services import revisao_individual as rev

# ------------------------------------------------------------------ serviços (público)
servicos = APIRouter(prefix="/servicos", tags=["Serviços"])


def _servico_out(s: Servico) -> ServicoOut:
    cfg = catalogo.servico(s.codigo) or {}
    docs = [{**d, "rotulo": catalogo.rotulo_tipo(d["tipo"])} for d in s.documentos_exigidos]
    return ServicoOut.model_validate({**{c: getattr(s, c) for c in ServicoOut.model_fields if hasattr(s, c)},
                                      "documentos_exigidos": docs, "gera_protocolo": cfg.get("gera_protocolo", True)})


@servicos.get("", response_model=list[ServicoOut], summary="Catálogo de serviços (público)")
def listar_servicos(busca: str | None = Query(default=None, max_length=100), db: Session = Depends(get_db)):
    itens = db.scalars(select(Servico).where(Servico.disponibilidade != "indisponivel").order_by(Servico.codigo)).all()
    if busca:
        b = catalogo.normalizar(busca)
        itens = [s for s in itens if b in catalogo.normalizar(f"{s.nome} {s.descricao} {' '.join(s.palavras_chave)}")]
    return [_servico_out(s) for s in itens]


@servicos.get("/{codigo}", response_model=ServicoOut)
def obter_servico(codigo: str, db: Session = Depends(get_db)):
    s = db.scalar(select(Servico).where(Servico.codigo == codigo.upper()))
    if not s:
        raise NaoEncontrado("Serviço não encontrado.")
    return _servico_out(s)


# ------------------------------------------------------------------ simulação (público, determinística)
simulacao = APIRouter(prefix="/simulacao", tags=["Simulação previdenciária"])


@simulacao.post("/aposentadoria", summary="Simulação orientativa (motor determinístico; sem IA)")
def simular_aposentadoria(entrada: EntradaSimulacao):
    return simular(entrada).to_dict()


# ------------------------------------------------------------------ chat
chat = APIRouter(prefix="/chat", tags=["Assistente TchapIA"])


def _conversa(db: Session, ator: Ator, conversa_id: uuid.UUID) -> Conversa:
    c = db.scalar(select(Conversa).where(Conversa.id == conversa_id, Conversa.usuario_id == ator.usuario_id))
    if c is None:  # isolamento: conversa de outro usuário é tratada como inexistente
        raise NaoEncontrado("Conversa não encontrada.")
    return c


@chat.post("/conversas", response_model=ConversaOut, status_code=201)
def nova_conversa(ator: Ator = Depends(exigir(P.CHAT_USAR)), db: Session = Depends(get_db)):
    c = Conversa(usuario_id=ator.usuario_id, expira_em=datetime.now(UTC) + timedelta(days=get_settings().retencao_conversas_dias))
    db.add(c)
    db.commit()
    return c


@chat.get("/conversas", response_model=list[ConversaOut])
def listar_conversas(ator: Ator = Depends(exigir(P.CHAT_USAR)), db: Session = Depends(get_db)):
    return db.scalars(select(Conversa).where(Conversa.usuario_id == ator.usuario_id).order_by(Conversa.criado_em.desc()).limit(50)).all()


@chat.get("/conversas/{conversa_id}/mensagens", response_model=list[MensagemOut])
def mensagens(conversa_id: uuid.UUID, ator: Ator = Depends(exigir(P.CHAT_USAR)), db: Session = Depends(get_db)):
    c = _conversa(db, ator, conversa_id)
    return db.scalars(select(Mensagem).where(Mensagem.conversa_id == c.id).order_by(Mensagem.criado_em)).all()


def _trocar(db: Session, ator: Ator, c: Conversa, texto: str, origem: str) -> TrocaOut:
    if not c.ativa:
        raise ErroAplicacao("Conversa encerrada. Inicie uma nova conversa.")
    ratelimit.verificar(f"chat:{ator.usuario_id}", get_settings().rate_limit_chat_por_minuto)
    mu, ma, r = previa_chat.processar_mensagem(db, ator, c, texto, origem)
    auditoria.registrar(db, "chat.mensagem", "conversa", c.id, usuario_id=ator.usuario_id, perfil=ator.perfil_principal,
                        etapa=r.intencao, resultado="alerta" if r.alerta_seguranca else "sucesso",
                        detalhes={"servico": r.servico, "fontes": [f["identificador"] for f in r.fontes], "modo": r.modo,
                                  "encaminhada_humano": r.encaminhada_humano})
    db.commit()
    return TrocaOut(mensagem_usuario=MensagemOut.model_validate(mu), resposta=MensagemOut.model_validate(ma),
                    sugestoes=r.sugestoes, acoes=r.acoes, perfil=r.perfil)


@chat.post("/conversas/{conversa_id}/mensagens", response_model=TrocaOut, status_code=201)
def enviar(conversa_id: uuid.UUID, dados: MensagemIn, ator: Ator = Depends(exigir(P.CHAT_USAR)), db: Session = Depends(get_db)):
    return _trocar(db, ator, _conversa(db, ator, conversa_id), dados.conteudo, dados.origem)


async def _transcrever_upload(arquivo: UploadFile) -> str:
    from app.ai.transcricao import transcrever

    conteudo = await arquivo.read(10 * 1024 * 1024 + 1)
    arq = validacao.validar(arquivo.filename or "audio.webm", conteudo)
    if arq.formato != "audio":
        raise ArquivoInvalido("Envie um arquivo de áudio.")
    res = transcrever(conteudo, arq.nome)
    if res.erro or not res.texto.strip():
        raise ErroAplicacao(res.erro or "Não foi possível transcrever o áudio. Digite sua mensagem.")
    return res.texto.strip()


@chat.post("/conversas/{conversa_id}/audio", response_model=TrocaOut, status_code=201, summary="Mensagem por áudio (transcrita)")
async def enviar_audio(conversa_id: uuid.UUID, arquivo: UploadFile = File(...), ator: Ator = Depends(exigir(P.CHAT_USAR)),
                       db: Session = Depends(get_db)):
    c = _conversa(db, ator, conversa_id)
    return _trocar(db, ator, c, await _transcrever_upload(arquivo), "audio")


# ---- atendimento sem login: orientação pública, sem persistir mensagens e sem acesso a dados de usuário
def _responder_publico(db: Session, request: Request, texto: str, anteriores: list[str], origem: str,
                       transcricao: str | None = None) -> RespostaChatPublicaOut:
    ip = ip_cliente(request)
    ratelimit.verificar(f"chat-publico:{ip}", get_settings().rate_limit_chat_por_minuto)
    visitante = Ator(None, ("VISITANTE",), ip, "visitante")
    r = previa_chat.responder(db, visitante, texto[:4000], [a[:4000] for a in anteriores[-6:]], visitante=True)
    auditoria.registrar(db, "chat.mensagem_publica", "chat_publico", None, etapa=r.intencao, ip=ip,
                        resultado="alerta" if r.alerta_seguranca else "sucesso",
                        detalhes={"servico": r.servico, "fontes": [f["identificador"] for f in r.fontes], "modo": r.modo,
                                  "origem": origem})
    db.commit()
    return RespostaChatPublicaOut(conteudo=r.conteudo, transcricao=transcricao, intencao=r.intencao, servico_codigo=r.servico,
                              fontes=r.fontes, encaminhada_humano=r.encaminhada_humano, alerta_seguranca=r.alerta_seguranca,
                              modo_geracao=r.modo, sugestoes=r.sugestoes, acoes=r.acoes)


@chat.post("/publico/mensagens", response_model=RespostaChatPublicaOut, summary="Conversa sem login (não gravada)")
def enviar_publico(dados: MensagemPublicaIn, request: Request, db: Session = Depends(get_db)):
    return _responder_publico(db, request, dados.conteudo, dados.anteriores, dados.origem)


@chat.post("/publico/audio", response_model=RespostaChatPublicaOut, summary="Áudio sem login (transcrito; não gravado)")
async def enviar_audio_publico(request: Request, arquivo: UploadFile = File(...), anteriores: list[str] = Form(default=[]),
                               db: Session = Depends(get_db)):
    ratelimit.verificar(f"chat-publico-audio:{ip_cliente(request)}", 10)
    texto = await _transcrever_upload(arquivo)
    return _responder_publico(db, request, texto, anteriores, "audio", transcricao=texto)


@chat.get("/audio/disponivel", summary="Indica se o servidor transcreve áudio")
def audio_disponivel():
    from app.ai.transcricao import provedor_disponivel

    return {"disponivel": provedor_disponivel()}


@chat.post("/conversas/{conversa_id}/encerrar", response_model=ConversaOut)
def encerrar(conversa_id: uuid.UUID, ator: Ator = Depends(exigir(P.CHAT_USAR)), db: Session = Depends(get_db)):
    c = _conversa(db, ator, conversa_id)
    c.ativa, c.encerrada_em = False, datetime.now(UTC)
    db.commit()
    return c


@chat.delete("/conversas/{conversa_id}", status_code=204, summary="Exclui a conversa e suas mensagens")
def excluir(conversa_id: uuid.UUID, ator: Ator = Depends(exigir(P.CHAT_USAR)), db: Session = Depends(get_db)):
    c = _conversa(db, ator, conversa_id)
    db.delete(c)
    auditoria.registrar(db, "chat.conversa_excluida", "conversa", conversa_id, usuario_id=ator.usuario_id)
    db.commit()


@chat.get("/sugestoes")
def sugestoes():
    return {"sugestoes": previa_chat.SUGESTOES}


# ------------------------------------------------------------------ revisão individual
revisoes = APIRouter(prefix="/revisoes/individuais", tags=["Aprovações do gestor"])


@revisoes.get("", response_model=Pagina[SolicitacaoResumo], summary="Fila de revisão")
def fila_revisao(situacao: str = "AGUARDANDO_REVISAO", pagina: int = Query(default=1, ge=1), tamanho: int = Query(default=20, ge=1, le=100),
                 ator: Ator = Depends(exigir(P.MINUTA_LER)), db: Session = Depends(get_db)):
    from app.api.v1.solicitacoes import _resumo

    itens, total = rev.fila(db, ator, situacao, pagina, tamanho)
    return Pagina(itens=[_resumo(db, s, ator) for s in itens], total=total, pagina=pagina, tamanho=tamanho)


@revisoes.get("/{solicitacao_id}", summary="Minuta vigente + dicionário + evidências")
def obter_revisao(solicitacao_id: uuid.UUID, ator: Ator = Depends(exigir(P.MINUTA_LER)), db: Session = Depends(get_db)):
    from app.api.v1.solicitacoes import analise

    return analise(solicitacao_id, ator, db)


def _decidir(decisao: str):
    def endpoint(solicitacao_id: uuid.UUID, dados: DecisaoIn, ator: Ator = Depends(exigir(P.REVISAO_INDIVIDUAL_DECIDIR)),
                 db: Session = Depends(get_db)):
        r = rev.decidir(db, ator, solicitacao_id, decisao, dados.justificativa, dados.versao, dados.hash_conteudo)
        db.commit()
        from app.services.telemetria import emitir
        emitir("HUMAN_REVIEW_APPROVED" if decisao == "aprovar" else "HUMAN_REVIEW_REJECTED" if decisao == "reprovar" else "MISSING_INFORMATION",
            {"decisao": decisao, "versao": dados.versao, "estado": r["situacao"]}, solicitacao_id=solicitacao_id)
        if decisao == "aprovar":
            emitir("RESPONSE_RELEASED", {"versao": dados.versao, "estado": "RESPONDIDA"}, solicitacao_id=solicitacao_id)
        return r
    return endpoint


revisoes.add_api_route("/{solicitacao_id}/aprovar", _decidir("aprovar"), methods=["POST"], summary="Aprova a versão vista (libera resposta)")
revisoes.add_api_route("/{solicitacao_id}/reprovar", _decidir("reprovar"), methods=["POST"], summary="Reprova (bloqueia publicação)")
revisoes.add_api_route("/{solicitacao_id}/solicitar-correcao", _decidir("solicitar_correcao"), methods=["POST"], summary="Solicita correção")


@revisoes.post("/{solicitacao_id}/minuta", summary="Edita a minuta (nova versão; invalida aprovação anterior)")
def editar_minuta(solicitacao_id: uuid.UUID, dados: EdicaoMinutaIn, ator: Ator = Depends(exigir(P.MINUTA_EDITAR)),
                  db: Session = Depends(get_db)):
    r = rev.editar(db, ator, solicitacao_id, dados.minuta_texto, dados.versao_base, dados.justificativa, dados.dados_corrigidos)
    db.commit()
    return r


# ------------------------------------------------------------------ notificações
notificacoes = APIRouter(prefix="/notificacoes", tags=["Notificações"])


@notificacoes.get("")
def listar_notificacoes(ator: Ator = Depends(ator_atual), db: Session = Depends(get_db)):
    ns = db.scalars(select(Notificacao).where(Notificacao.usuario_id == ator.usuario_id).order_by(Notificacao.criado_em.desc()).limit(50)).all()
    return [{"id": str(n.id), "titulo": n.titulo, "mensagem": n.mensagem, "link": n.link, "lida": n.lida,
             "criado_em": n.criado_em.isoformat()} for n in ns]


@notificacoes.post("/marcar-lidas", status_code=204)
def marcar_lidas(ator: Ator = Depends(ator_atual), db: Session = Depends(get_db)):
    db.execute(update(Notificacao).where(Notificacao.usuario_id == ator.usuario_id).values(lida=True))
    db.commit()


# ------------------------------------------------------------------ saúde
health = APIRouter(prefix="/health", tags=["Operação"])


@health.get("/live")
def live():
    return {"status": "ok"}


@health.get("/ready")
def ready(db: Session = Depends(get_db)):
    from fastapi.responses import JSONResponse

    checks = {}
    try:
        db.execute(text("SELECT 1"))
        checks["postgres"] = "ok"
        checks["pgvector"] = "ok" if db.scalar(text("SELECT count(*) FROM pg_extension WHERE extname='vector'")) else "ausente"
        checks["migracoes"] = db.scalar(text("SELECT version_num FROM operacional.alembic_version"))
    except Exception as e:
        checks["postgres"] = f"erro: {type(e).__name__}"
    try:
        import redis

        redis.Redis.from_url(get_settings().redis_url, socket_timeout=1).ping()
        checks["redis"] = "ok"
    except Exception:
        checks["redis"] = "indisponivel"
    ok = checks.get("postgres") == "ok" and checks.get("pgvector") == "ok"
    return JSONResponse(status_code=200 if ok else 503, content={"status": "ok" if ok else "degradado", "checks": checks})
