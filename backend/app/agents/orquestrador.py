"""TchapIA Orchestrator — agente coordenador (RF11).

Percepção: gatilho (tarefa), estado da solicitação, anexos e resultados das ferramentas.
Decisão: plano determinístico por tipo de tarefa + ramificações por resultado (pendências,
evidência, erro). Ação: somente via ferramentas do REGISTRO (contratos, permissões, auditoria).
O modelo de linguagem (quando configurado) atua dentro das ferramentas de geração; transições de
estado, cálculos, permissões e liberação de respostas são decididos por código.
"""

from __future__ import annotations

import logging
import time
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai import llm
from app.core.config import get_settings
from app.core.logging import correlation_id_var
from app.domain.estados import Situacao
from app.models.auditoria import ExecucaoAgente
from app.models.operacional import Solicitacao
from app.security.contexto import Ator
from app.services import auditoria
from app.services import solicitacoes as svc
from app.tools import ferramentas  # noqa: F401 (registra ferramentas)
from app.tools.registry import REGISTRO, ContextoFerramenta

log = logging.getLogger("mtprev.agente")
NOME = "TchapIA Orchestrator"

PEAS = {
    "desempenho": ["precisão da classificação", "fundamentação (fontes válidas citadas)", "cobertura de evidências",
                   "segurança (zero aprovação automática)", "rastreabilidade", "latência", "taxa de falhas"],
    "ambiente": ["portal do cidadão", "solicitações", "documentos anexados", "acervo institucional", "PostgreSQL",
                 "responsáveis humanos (analista, revisor, gestor)"],
    "atuadores": [f.nome for f in REGISTRO.listar()],
    "sensores": ["mensagens do cidadão", "arquivos enviados", "registros e estados no banco", "resultados das ferramentas"],
}
LIMITES_AUTONOMIA = [
    "Não aprova, reprova nem publica respostas (não há ferramenta para isso).",
    "Só muda o estado para AGUARDANDO_REVISAO ou AGUARDANDO_COMPLEMENTACAO (ou ERRO_PROCESSAMENTO em falha).",
    "Não executa SQL arbitrário: acessa dados apenas por ferramentas com parâmetros validados.",
    "Consultas a protocolos respeitam o escopo do usuário autenticado.",
    "Limite de chamadas, timeout e novas tentativas configuráveis (AGENTE_*).",
]



def _bloquear(db: Session, solicitacao_id: uuid.UUID) -> Solicitacao | None:
    """SELECT ... FOR UPDATE OF solicitacoes (os relacionamentos carregados por LEFT JOIN não podem ser bloqueados)."""
    return db.scalar(select(Solicitacao).where(Solicitacao.id == solicitacao_id)
                     .with_for_update(of=Solicitacao).execution_options(populate_existing=True))

def _plano(sol: Solicitacao) -> list[str]:
    plano = ["classificar_solicitacao"]
    for d in sol.documentos:
        if d.status in ("recebido", "processando", "erro"):
            plano.append(f"{'transcrever_audio' if d.formato == 'audio' else 'extrair_documento'}:{d.id}")
    plano += ["validar_dados", "verificar_duplicidade", "identificar_pendencias", "buscar_acervo", "consultar_regras"]
    if sol.categoria == "MTP02":
        plano.append("simular_previdencia")
    plano += ["gerar_minuta_individual", "encaminhar_revisao"]
    return plano


def processar_solicitacao(db: Session, solicitacao_id: uuid.UUID, tarefa: str = "processar_solicitacao",
                          tentativa: int = 1) -> dict:
    """Executa (ou retoma) o processamento. Idempotente: etapas concluídas são reaproveitadas."""
    s = get_settings()
    ator = Ator.sistema("agente")
    sol = _bloquear(db, solicitacao_id)
    if sol is None:
        raise ValueError("Solicitação inexistente.")
    if sol.situacao in (Situacao.RECEBIDA.value, Situacao.AGUARDANDO_COMPLEMENTACAO.value, Situacao.ERRO_PROCESSAMENTO.value,
                        Situacao.REPROVADA.value, Situacao.EM_CORRECAO.value):
        svc.transitar(db, sol, Situacao.EM_PROCESSAMENTO, "processamento_iniciado",
                      "Sua solicitação está sendo analisada.", ator, detalhes={"tarefa": tarefa})
    elif sol.situacao != Situacao.EM_PROCESSAMENTO.value:
        return {"ignorada": True, "motivo": f"situação {sol.situacao} não requer processamento"}
    db.commit()  # ponto de retomada: estado EM_PROCESSAMENTO persistido

    plano = _plano(sol)
    exe = ExecucaoAgente(correlation_id=correlation_id_var.get() or uuid.uuid4().hex, tarefa=tarefa, solicitacao_id=sol.id,
                         protocolo=sol.protocolo, plano=plano, modelo=llm.nome_modelo(), versao_prompt=s.versao_prompt,
                         tentativa=tentativa)
    db.add(exe)
    db.flush()
    ctx = ContextoFerramenta(db=db, ator=ator, papel="orquestrador", execucao_id=exe.id)
    inicio = time.perf_counter()
    try:
        cls = REGISTRO.executar(ctx, "classificar_solicitacao", {"texto": sol.descricao, "servico_informado": sol.categoria})
        for etapa in plano:
            if ":" in etapa:
                nome, doc_id = etapa.split(":", 1)
                REGISTRO.executar(ctx, nome, {"documento_id": doc_id})
                db.commit()  # cada documento concluído é preservado em caso de falha posterior
        REGISTRO.executar(ctx, "validar_dados", {"solicitacao_id": sol.id})
        dup = REGISTRO.executar(ctx, "verificar_duplicidade", {"solicitacao_id": sol.id})
        pend = REGISTRO.executar(ctx, "identificar_pendencias", {"solicitacao_id": sol.id})
        cfg = REGISTRO.executar(ctx, "consultar_regras", {"servico": sol.categoria, "dados": sol.dados_informados or {}})
        evid = REGISTRO.executar(ctx, "buscar_acervo", {"consulta": f"{cfg.nome}: {sol.descricao[:400]}", "servico": sol.categoria})
        simulacao = None
        if sol.categoria == "MTP02" and pend.bloqueantes == 0:
            from app.core.errors import ErroAplicacao
            from app.services.processamento import consolidar_dados, entrada_simulacao

            try:
                simulacao = REGISTRO.executar(ctx, "simular_previdencia", entrada_simulacao(consolidar_dados(db, sol))).resultado
            except ErroAplicacao as e:
                simulacao = {"situacao": "nao_concluida", "regras": [], "aviso": "", "erro": e.mensagem}
        minuta = REGISTRO.executar(ctx, "gerar_minuta_individual", {"solicitacao_id": sol.id, "simulacao": simulacao})
        if pend.bloqueantes > 0:
            destino, motivo = "complementacao", f"{pend.bloqueantes} pendência(s) bloqueante(s)"
        else:
            destino, motivo = "revisao", f"minuta v{minuta.versao} ({minuta.resultado_proposto}); evidências: {minuta.cobertura}"
        enc = REGISTRO.executar(ctx, "encaminhar_revisao", {"solicitacao_id": sol.id, "destino": destino, "motivo": motivo})
        exe.situacao = "concluida"
        exe.encaminhado_humano = True
        exe.fontes = [{"identificador": e.identificador, "pagina": e.pagina} for e in evid.evidencias]
        resultado = {"situacao": enc.situacao, "minuta_versao": minuta.versao, "pendencias": pend.bloqueantes,
                     "classificacao": cls.servico_sugerido, "duplicidades": dup.solicitacoes_abertas_mesmo_servico,
                     "evidencia_suficiente": evid.suficiente}
    except Exception as e:
        db.rollback()
        log.exception("falha_processamento protocolo=%s", sol.protocolo)
        sol = _bloquear(db, solicitacao_id)
        if sol.situacao == Situacao.EM_PROCESSAMENTO.value:
            svc.transitar(db, sol, Situacao.ERRO_PROCESSAMENTO, "erro_processamento",
                          "Ocorreu uma falha técnica no processamento. A equipe foi notificada e o processamento será retomado.",
                          ator, detalhes={"erro": type(e).__name__})
        exe = ExecucaoAgente(correlation_id=correlation_id_var.get() or uuid.uuid4().hex, tarefa=tarefa, solicitacao_id=sol.id,
                             protocolo=sol.protocolo, plano=plano, modelo=llm.nome_modelo(), versao_prompt=s.versao_prompt,
                             tentativa=tentativa, situacao="falha", erro=f"{type(e).__name__}: {str(e)[:500]}",
                             chamadas_ferramentas=ctx.chamadas, encaminhado_humano=True)
        db.add(exe)
        exe.finalizado_em = datetime.now(UTC)
        exe.duracao_ms = int((time.perf_counter() - inicio) * 1000)
        auditoria.registrar(db, "agente.falha", "solicitacao", sol.id, protocolo=sol.protocolo, etapa="ERRO_PROCESSAMENTO",
                            resultado="falha", detalhes={"erro": type(e).__name__, "tentativa": tentativa})
        db.commit()
        raise
    exe.chamadas_ferramentas = ctx.chamadas
    exe.tokens_entrada, exe.tokens_saida, exe.custo_estimado_usd = ctx.tokens_entrada, ctx.tokens_saida, ctx.custo_usd
    exe.finalizado_em = datetime.now(UTC)
    exe.duracao_ms = int((time.perf_counter() - inicio) * 1000)
    auditoria.registrar(db, "agente.processamento_concluido", "solicitacao", sol.id, protocolo=sol.protocolo,
                        etapa=sol.situacao, versao_artefato=resultado["minuta_versao"],
                        detalhes={**resultado, "modelo": exe.modelo, "versao_prompt": exe.versao_prompt,
                                  "chamadas": ctx.chamadas, "fontes": exe.fontes})
    db.commit()
    return resultado
