"""Rotas de dashboard, relatórios, acervo, auditoria, monitoramento do agente e administração."""

from __future__ import annotations

import csv
import io
import uuid
from datetime import date

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.agents.orquestrador import LIMITES_AUTONOMIA, NOME, PEAS
from app.api.deps import exigir
from app.core.config import get_settings
from app.core.database import get_db
from app.core.errors import Conflito, ErroAplicacao, NaoEncontrado
from app.models.acervo import ChunkDocumento, DocumentoAcervo, VersaoDocumento
from app.models.auditoria import EventoAuditoria, ExecucaoAgente, ExecucaoFerramenta
from app.models.operacional import ParametroAplicacao, Servico, Solicitacao, TarefaProcessamento
from app.models.usuarios import Perfil, Usuario
from app.rag import indexador, recuperacao
from app.schemas.comum import (
    AcervoOut,
    AcervoUpdate,
    DesativarIn,
    RelatorioIn,
    RelatorioOut,
    RevisaoRelatorioIn,
    ServicoUpdate,
    UsuarioAdminIn,
    UsuarioAdminUpdate,
    UsuarioOut,
)
from app.security import senhas
from app.security.contexto import Ator
from app.security.rbac import P
from app.security.rbac import Perfil as PerfilEnum
from app.services import auditoria, dashboard, relatorios, robo_bancos
from app.tools.registry import REGISTRO

# ------------------------------------------------------------------ robô de solidez bancária (BCB)
invest = APIRouter(prefix="/investimentos", tags=["Investimentos — Banco Central Robô"])


@invest.get("/bancos", summary="Último ranking de solidez bancária (IF.data/BCB) e situação da execução do robô")
def ranking_bancos(_: Ator = Depends(exigir(P.DASHBOARD_VER))):
    return {"ranking": robo_bancos.ultimo(), "execucao": robo_bancos.estado()}


@invest.post("/bancos/atualizar", status_code=202, summary="Dispara o robô em segundo plano (consulta o Banco Central)")
def atualizar_bancos(ator: Ator = Depends(exigir(P.DASHBOARD_VER)), db: Session = Depends(get_db)):
    iniciou, execucao = robo_bancos.iniciar()
    if iniciou:
        auditoria.registrar(db, "investimentos.robo_bancos", "ranking_bancos", None, usuario_id=ator.usuario_id,
                            perfil=",".join(ator.perfis), detalhes={"acao": "execucao_manual"})
        db.commit()
    return {"iniciado": iniciou, "execucao": execucao}


# ------------------------------------------------------------------ dashboard
dash = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _filtros(inicio: date | None = None, fim: date | None = None, categoria: str | None = Query(default=None, pattern=r"^[A-Z0-9,]+$"),
             situacao: str | None = Query(default=None, pattern=r"^[A-Z_,]+$")) -> dashboard.Filtros:
    if inicio and fim and inicio > fim:
        raise ErroAplicacao("Data inicial posterior à final.")
    return dashboard.Filtros(inicio, fim, categoria, situacao)


@dash.get("/indicadores", summary="Indicadores principais + fórmulas e denominadores")
def indicadores(f: dashboard.Filtros = Depends(_filtros), _: Ator = Depends(exigir(P.DASHBOARD_VER)), db: Session = Depends(get_db)):
    d = dashboard.calcular(db, f)
    return {"indicadores": d["indicadores"], "metadados": d["metadados"], "filtros": d["filtros"]}


@dash.get("/series", summary="Séries dos 5 gráficos")
def series(f: dashboard.Filtros = Depends(_filtros), _: Ator = Depends(exigir(P.DASHBOARD_VER)), db: Session = Depends(get_db)):
    return dashboard.calcular(db, f)["series"]


@dash.get("/tabelas", summary="As 5 tabelas do dashboard")
def tabelas(f: dashboard.Filtros = Depends(_filtros), _: Ator = Depends(exigir(P.DASHBOARD_VER)), db: Session = Depends(get_db)):
    return dashboard.calcular(db, f)["tabelas"]


@dash.get("/exportar", summary="Exporta indicadores e tabelas (CSV ou XLSX)")
def exportar(formato: str = Query(default="csv", pattern="^(csv|xlsx)$"), f: dashboard.Filtros = Depends(_filtros),
             ator: Ator = Depends(exigir(P.DASHBOARD_VER)), db: Session = Depends(get_db)):
    d = dashboard.calcular(db, f)
    auditoria.registrar(db, "dashboard.exportado", "dashboard", None, usuario_id=ator.usuario_id, detalhes={"formato": formato, "filtros": f.to_dict()})
    db.commit()
    blocos = {"indicadores": [{"indicador": k, "valor": v, "formula": dashboard.FORMULAS.get(k)} for k, v in d["indicadores"].items()]}
    blocos.update(d["tabelas"])
    if formato == "csv":
        buf = io.StringIO()
        w = csv.writer(buf, delimiter=";")
        for nome, linhas in blocos.items():
            w.writerow([f"# {nome}"])
            if linhas:
                w.writerow(linhas[0].keys())
                for linha in linhas:
                    w.writerow(linha.values())
            w.writerow([])
        return Response(buf.getvalue().encode("utf-8-sig"), media_type="text/csv",
                        headers={"Content-Disposition": 'attachment; filename="mtprev_indicadores.csv"'})
    import pandas as pd

    out = io.BytesIO()
    with pd.ExcelWriter(out, engine="openpyxl") as xw:
        for nome, linhas in blocos.items():
            pd.DataFrame(linhas or [{"info": "sem dados"}]).to_excel(xw, sheet_name=nome[:31], index=False)
    return Response(out.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="mtprev_indicadores.xlsx"'})


# ------------------------------------------------------------------ relatórios
rel = APIRouter(prefix="/relatorios", tags=["Relatórios gerenciais"])


@rel.post("", response_model=RelatorioOut, status_code=201, summary="Gera minuta de relatório sob demanda (snapshot congelado)")
def criar_relatorio(dados: RelatorioIn, ator: Ator = Depends(exigir(P.RELATORIO_SOLICITAR)), db: Session = Depends(get_db)):
    r = relatorios.criar(db, ator, dashboard.Filtros(dados.inicio, dados.fim, dados.categoria, dados.situacao), dados.titulo)
    db.commit()
    return r


@rel.get("", response_model=list[RelatorioOut])
def listar_relatorios(situacao: str | None = None, ator: Ator = Depends(exigir(P.RELATORIO_LER)), db: Session = Depends(get_db)):
    return relatorios.listar(db, ator, situacao)


@rel.get("/{relatorio_id}")
def obter_relatorio(relatorio_id: uuid.UUID, ator: Ator = Depends(exigir(P.RELATORIO_LER)), db: Session = Depends(get_db)):
    r = relatorios.obter(db, ator, relatorio_id)
    return {"relatorio": RelatorioOut.model_validate(r).model_dump(mode="json"),
            "snapshot": {"id": str(r.snapshot.id), "hash": r.snapshot.hash, "versao_dados": r.snapshot.versao_dados,
                         "versao_formulas": r.snapshot.versao_formulas, "criado_em": r.snapshot.criado_em.isoformat(),
                         "dados": r.snapshot.dados},
            "revisoes": [{"decisao": x.decisao, "justificativa": x.justificativa, "versao": x.versao_relatorio,
                          "revisor_id": str(x.revisor_id), "criado_em": x.criado_em.isoformat()} for x in r.revisoes],
            "numeros_fora_do_snapshot": relatorios.validar_numeros(r.texto, r.snapshot.dados)}


@rel.get("/{relatorio_id}/versoes", response_model=list[RelatorioOut], summary="Histórico de versões (comparação)")
def versoes_relatorio(relatorio_id: uuid.UUID, ator: Ator = Depends(exigir(P.RELATORIO_LER)), db: Session = Depends(get_db)):
    return relatorios.versoes(db, ator, relatorio_id)


@rel.post("/{relatorio_id}/revisoes", response_model=RelatorioOut, summary="Editar, aprovar, reprovar ou solicitar correção")
def revisar_relatorio(relatorio_id: uuid.UUID, dados: RevisaoRelatorioIn, ator: Ator = Depends(exigir(P.RELATORIO_REVISAR)),
                      db: Session = Depends(get_db)):
    r = relatorios.revisar(db, ator, relatorio_id, dados.decisao, dados.justificativa, dados.versao, dados.texto_editado)
    db.commit()
    from app.services.telemetria import emitir
    emitir("HUMAN_REVIEW_APPROVED" if dados.decisao == "aprovar" else "HUMAN_REVIEW_REJECTED" if dados.decisao == "reprovar" else "DRAFT_GENERATED",
        {"relatorio_id": str(r.id), "versao": r.versao, "estado": r.situacao, "decisao": dados.decisao})
    return r


@rel.get("/{relatorio_id}/download", summary="PDF do relatório aprovado")
def download(relatorio_id: uuid.UUID, ator: Ator = Depends(exigir(P.RELATORIO_LER)), db: Session = Depends(get_db)):
    r = relatorios.obter(db, ator, relatorio_id)
    if r.situacao != "aprovado":
        raise Conflito("Somente relatórios aprovados podem ser baixados.")
    pdf = relatorios.gerar_pdf(r)
    auditoria.registrar(db, "relatorio.download", "relatorio", r.id, usuario_id=ator.usuario_id, versao_artefato=r.versao)
    db.commit()
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="relatorio_v{r.versao}.pdf"'})


# ------------------------------------------------------------------ acervo
acervo = APIRouter(prefix="/acervo", tags=["Acervo institucional"])


@acervo.get("/documentos")
def listar_acervo(busca: str | None = Query(default=None, max_length=100), status: str | None = None, servico: str | None = None,
                  pagina: int = Query(default=1, ge=1), tamanho: int = Query(default=30, ge=1, le=100),
                  _: Ator = Depends(exigir(P.ACERVO_LER)), db: Session = Depends(get_db)):
    stmt = select(DocumentoAcervo)
    if busca:
        stmt = stmt.where(DocumentoAcervo.titulo.ilike(f"%{busca}%") | DocumentoAcervo.identificador.ilike(f"%{busca}%"))
    if status:
        stmt = stmt.where(DocumentoAcervo.status_autorizacao == status)
    if servico:
        stmt = stmt.where(DocumentoAcervo.servicos_relacionados.any(servico))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    docs = db.scalars(stmt.order_by(DocumentoAcervo.identificador).offset((pagina - 1) * tamanho).limit(tamanho)).all()
    resumo = dict(db.execute(select(DocumentoAcervo.status_autorizacao, func.count()).group_by(DocumentoAcervo.status_autorizacao)).all())
    chunks = db.scalar(select(func.count()).select_from(ChunkDocumento))
    return {"itens": [AcervoOut.model_validate(d).model_dump(mode="json") for d in docs], "total": total, "pagina": pagina,
            "tamanho": tamanho, "resumo": {"por_status": resumo, "chunks": chunks}}


@acervo.post("/documentos", response_model=AcervoOut, status_code=201, summary="Cadastra fonte autorizada (texto já extraído)")
def cadastrar_acervo(dados: dict, ator: Ator = Depends(exigir(P.ACERVO_GERENCIAR)), db: Session = Depends(get_db)):
    obrig = ["identificador", "titulo", "tipo_documental", "formato", "texto"]
    if any(not dados.get(k) for k in obrig):
        raise ErroAplicacao(f"Campos obrigatórios: {', '.join(obrig)}.")
    meta = {k: v for k, v in dados.items() if k in indexador.CAMPOS_META}
    meta.setdefault("data_acesso", date.today())
    doc = indexador.registrar_documento(db, str(dados["identificador"])[:80], meta, status_autorizacao="pendente")
    doc.cadastrado_por_id = ator.usuario_id
    indexador.registrar_versao(db, doc, str(dados["texto"]))
    auditoria.registrar(db, "acervo.cadastrado", "documento_acervo", doc.id, usuario_id=ator.usuario_id)
    db.commit()
    return doc


@acervo.patch("/documentos/{doc_id}", response_model=AcervoOut, summary="Atualiza vigência/autorização/serviços")
def atualizar_acervo(doc_id: uuid.UUID, dados: AcervoUpdate, ator: Ator = Depends(exigir(P.ACERVO_GERENCIAR)), db: Session = Depends(get_db)):
    doc = db.get(DocumentoAcervo, doc_id) or (_ for _ in ()).throw(NaoEncontrado("Documento não encontrado."))
    if dados.status_autorizacao == "autorizado" and doc.contem_dados_pessoais:
        raise Conflito("Documento com dados pessoais não pode integrar o acervo compartilhado.")
    for k, v in dados.model_dump(exclude_none=True).items():
        setattr(doc, k, v)
    auditoria.registrar(db, "acervo.atualizado", "documento_acervo", doc.id, usuario_id=ator.usuario_id, detalhes=dados.model_dump(exclude_none=True))
    db.commit()
    return doc


@acervo.post("/documentos/{doc_id}/indexar", summary="Indexa a versão atual (idempotente)")
def indexar(doc_id: uuid.UUID, ator: Ator = Depends(exigir(P.ACERVO_GERENCIAR)), db: Session = Depends(get_db)):
    v = db.scalar(select(VersaoDocumento).where(VersaoDocumento.documento_id == doc_id, VersaoDocumento.atual))
    if v is None:
        raise NaoEncontrado("Documento sem versão.")
    r = indexador.indexar_versao(db, v)
    auditoria.registrar(db, "acervo.indexado", "documento_acervo", doc_id, usuario_id=ator.usuario_id, detalhes=r)
    db.commit()
    return r


@acervo.post("/documentos/{doc_id}/desativar", response_model=AcervoOut)
def desativar(doc_id: uuid.UUID, dados: DesativarIn, ator: Ator = Depends(exigir(P.ACERVO_GERENCIAR)), db: Session = Depends(get_db)):
    doc = db.get(DocumentoAcervo, doc_id)
    if doc is None:
        raise NaoEncontrado("Documento não encontrado.")
    indexador.desativar(db, doc, dados.motivo, dados.excluir)
    auditoria.registrar(db, "acervo.desativado", "documento_acervo", doc.id, usuario_id=ator.usuario_id,
                        detalhes={"motivo": dados.motivo, "excluir": dados.excluir})
    db.commit()
    return doc


@acervo.get("/busca", summary="Testa a recuperação (trechos e pontuações)")
def testar_busca(q: str = Query(min_length=3, max_length=300), servico: str | None = None, historico: bool = False,
                 _: Ator = Depends(exigir(P.ACERVO_LER)), db: Session = Depends(get_db)):
    return recuperacao.buscar(db, q, servico, historico=historico).to_dict()


# ------------------------------------------------------------------ auditoria e agente
aud = APIRouter(prefix="/auditoria", tags=["Auditoria"])


def _evento(e: EventoAuditoria) -> dict:
    return {"seq": e.seq, "id": str(e.id), "ocorrido_em": e.ocorrido_em.isoformat(), "correlation_id": e.correlation_id,
            "usuario_id": str(e.usuario_id) if e.usuario_id else None, "perfil": e.perfil, "acao": e.acao, "recurso": e.recurso,
            "recurso_id": e.recurso_id, "protocolo": e.protocolo, "etapa": e.etapa, "resultado": e.resultado,
            "versao_artefato": e.versao_artefato, "detalhes": e.detalhes, "hash": e.hash}


@aud.get("/eventos")
def eventos(acao: str | None = None, protocolo: str | None = None, pagina: int = Query(default=1, ge=1),
            tamanho: int = Query(default=50, ge=1, le=200), _: Ator = Depends(exigir(P.AUDITORIA_LER)), db: Session = Depends(get_db)):
    stmt = select(EventoAuditoria)
    if acao:
        stmt = stmt.where(EventoAuditoria.acao.ilike(f"{acao}%"))
    if protocolo:
        stmt = stmt.where(EventoAuditoria.protocolo == protocolo)
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    itens = db.scalars(stmt.order_by(EventoAuditoria.seq.desc()).offset((pagina - 1) * tamanho).limit(tamanho)).all()
    return {"itens": [_evento(e) for e in itens], "total": total, "pagina": pagina, "tamanho": tamanho}


@aud.get("/solicitacoes/{solicitacao_id}")
def trilha(solicitacao_id: uuid.UUID, _: Ator = Depends(exigir(P.AUDITORIA_LER)), db: Session = Depends(get_db)):
    sol = db.get(Solicitacao, solicitacao_id)
    if sol is None:
        raise NaoEncontrado("Solicitação não encontrada.")
    evs = db.scalars(select(EventoAuditoria).where(EventoAuditoria.protocolo == sol.protocolo).order_by(EventoAuditoria.seq)).all()
    exes = db.scalars(select(ExecucaoAgente).where(ExecucaoAgente.solicitacao_id == sol.id).order_by(ExecucaoAgente.iniciado_em)).all()
    return {"protocolo": sol.protocolo, "eventos": [_evento(e) for e in evs],
            "execucoes_agente": [_execucao(db, x, True) for x in exes]}


@aud.get("/integridade", summary="Verifica a cadeia de hashes da auditoria")
def integridade(_: Ator = Depends(exigir(P.AUDITORIA_LER)), db: Session = Depends(get_db)):
    return auditoria.verificar_cadeia(db)


def _execucao(db: Session, x: ExecucaoAgente, ferramentas: bool = False) -> dict:
    d = {"id": str(x.id), "correlation_id": x.correlation_id, "tarefa": x.tarefa, "protocolo": x.protocolo, "situacao": x.situacao,
         "modelo": x.modelo, "versao_prompt": x.versao_prompt, "chamadas_ferramentas": x.chamadas_ferramentas, "tentativa": x.tentativa,
         "tokens_entrada": x.tokens_entrada, "tokens_saida": x.tokens_saida, "custo_estimado_usd": x.custo_estimado_usd,
         "fontes": x.fontes, "erro": x.erro, "iniciado_em": x.iniciado_em.isoformat(), "duracao_ms": x.duracao_ms, "plano": x.plano}
    if ferramentas:
        d["ferramentas"] = [{"ordem": f.ordem, "ferramenta": f.ferramenta, "sucesso": f.sucesso, "erro": f.erro, "tentativas": f.tentativas,
                             "duracao_ms": f.duracao_ms, "entrada": f.entrada_resumo, "saida": f.saida_resumo}
                            for f in db.scalars(select(ExecucaoFerramenta).where(ExecucaoFerramenta.execucao_id == x.id)
                                                .order_by(ExecucaoFerramenta.ordem))]
    return d


agente = APIRouter(prefix="/agente", tags=["Agente TchapIA Orchestrator"])


@agente.get("/especificacao", summary="Quadro PEAS, limites de autonomia e contratos das ferramentas")
def especificacao(_: Ator = Depends(exigir(P.PROCESSAMENTO_MONITORAR))):
    from app.tools.especializadas import REGISTRO_MTP
    return {"nome": NOME, "peas": PEAS, "limites_autonomia": LIMITES_AUTONOMIA,
            "ferramentas_especializadas": [{"nome": f.nome, "descricao": f.descricao,
                "entrada": f.entrada.model_json_schema(), "saida": f.saida.model_json_schema()} for f in REGISTRO_MTP.listar()],
            "ferramentas": [{"nome": f.nome, "descricao": f.descricao, "papeis": sorted(f.papeis),
                             "entrada": f.entrada.model_json_schema(), "saida": f.saida.model_json_schema()} for f in REGISTRO.listar()]}


@agente.get("/monitoramento", summary="Execuções, falhas, latência, tokens e custo estimado")
def monitoramento(_: Ator = Depends(exigir(P.PROCESSAMENTO_MONITORAR)), db: Session = Depends(get_db)):
    agg = db.execute(select(func.count(), func.count().filter(ExecucaoAgente.situacao == "falha"), func.avg(ExecucaoAgente.duracao_ms),
                            func.percentile_cont(0.95).within_group(ExecucaoAgente.duracao_ms), func.sum(ExecucaoAgente.tokens_entrada),
                            func.sum(ExecucaoAgente.tokens_saida), func.sum(ExecucaoAgente.custo_estimado_usd))).one()
    ferr = db.execute(select(ExecucaoFerramenta.ferramenta, func.count(), func.count().filter(~ExecucaoFerramenta.sucesso),
                             func.avg(ExecucaoFerramenta.duracao_ms)).group_by(ExecucaoFerramenta.ferramenta)
                      .order_by(ExecucaoFerramenta.ferramenta)).all()
    tarefas = dict(db.execute(select(TarefaProcessamento.situacao, func.count()).group_by(TarefaProcessamento.situacao)).all())
    ultimas = db.scalars(select(ExecucaoAgente).order_by(ExecucaoAgente.iniciado_em.desc()).limit(25)).all()
    s = get_settings()
    return {"resumo": {"execucoes": agg[0], "falhas": agg[1], "taxa_falhas": round(agg[1] / agg[0], 4) if agg[0] else None,
                       "latencia_media_ms": round(agg[2] or 0), "latencia_p95_ms": round(agg[3] or 0), "tokens_entrada": agg[4] or 0,
                       "tokens_saida": agg[5] or 0, "custo_estimado_usd": round(agg[6] or 0, 6)},
            "ferramentas": [{"ferramenta": n, "chamadas": c, "falhas": fl, "latencia_media_ms": round(m or 0)} for n, c, fl, m in ferr],
            "tarefas": tarefas, "ultimas_execucoes": [_execucao(db, x) for x in ultimas],
            "configuracao": {"llm_provedor": s.llm_provedor, "llm_modelo": s.llm_modelo if s.llm_provedor != "nenhum" else None,
                             "embeddings": f"{s.embeddings_provedor}:{s.embeddings_modelo}", "transcricao": s.transcricao_provedor,
                             "max_chamadas": s.agente_max_chamadas, "timeout_s": s.agente_timeout_ferramenta_s,
                             "max_tentativas": s.agente_max_tentativas, "versao_prompt": s.versao_prompt}}


@agente.get("/execucoes/{execucao_id}")
def execucao(execucao_id: uuid.UUID, _: Ator = Depends(exigir(P.PROCESSAMENTO_MONITORAR)), db: Session = Depends(get_db)):
    x = db.get(ExecucaoAgente, execucao_id)
    if x is None:
        raise NaoEncontrado("Execução não encontrada.")
    return _execucao(db, x, True)


# ------------------------------------------------------------------ administração
admin = APIRouter(prefix="/admin", tags=["Administração"])


@admin.get("/usuarios", response_model=list[UsuarioOut])
def usuarios(_: Ator = Depends(exigir(P.USUARIO_GERENCIAR)), db: Session = Depends(get_db)):
    return db.scalars(select(Usuario).order_by(Usuario.nome)).all()


@admin.post("/usuarios", response_model=UsuarioOut, status_code=201)
def criar_usuario(dados: UsuarioAdminIn, ator: Ator = Depends(exigir(P.USUARIO_GERENCIAR)), db: Session = Depends(get_db)):
    if db.scalar(select(Usuario.id).where(Usuario.email == dados.email.lower())):
        raise Conflito("E-mail já cadastrado.")
    if p := senhas.validar_forca(dados.senha):
        raise ErroAplicacao("Senha fraca.", {"problemas": p})
    perfis = _perfis(db, dados.perfis)
    u = Usuario(nome=dados.nome, email=dados.email.lower(), senha_hash=senhas.gerar_hash(dados.senha), perfis=perfis)
    db.add(u)
    db.flush()
    auditoria.registrar(db, "usuario.criado_admin", "usuario", u.id, usuario_id=ator.usuario_id, detalhes={"perfis": dados.perfis})
    db.commit()
    return u


def _perfis(db: Session, codigos: list[str]) -> list[Perfil]:
    validos = {p.value for p in PerfilEnum}
    if len(codigos) != 1 or any(c not in validos for c in codigos):
        raise ErroAplicacao(f"Selecione um perfil: {sorted(validos)}.")
    perfis = list(db.scalars(select(Perfil).where(Perfil.codigo.in_(codigos))).all())
    if len(perfis) != 1:
        raise ErroAplicacao("Perfil não configurado no banco. Execute a carga inicial.")
    return perfis


@admin.patch("/usuarios/{usuario_id}", response_model=UsuarioOut)
def atualizar_usuario(usuario_id: uuid.UUID, dados: UsuarioAdminUpdate, ator: Ator = Depends(exigir(P.USUARIO_GERENCIAR)),
                      db: Session = Depends(get_db)):
    u = db.get(Usuario, usuario_id)
    if u is None:
        raise NaoEncontrado("Usuário não encontrado.")
    if u.id == ator.usuario_id and dados.ativo is False:
        raise Conflito("Você não pode desativar o próprio usuário.")
    if u.id == ator.usuario_id and dados.perfis is not None and dados.perfis != [PerfilEnum.GESTOR]:
        raise Conflito("Você não pode remover seu próprio acesso de gestor.")
    if dados.perfis is not None:
        u.perfis = _perfis(db, dados.perfis)
    if dados.ativo is not None:
        u.ativo = dados.ativo
    auditoria.registrar(db, "usuario.atualizado_admin", "usuario", u.id, usuario_id=ator.usuario_id, detalhes=dados.model_dump(exclude_none=True))
    db.commit()
    return u


@admin.patch("/servicos/{codigo}", summary="Configura disponibilidade/descrição do serviço")
def configurar_servico(codigo: str, dados: ServicoUpdate, ator: Ator = Depends(exigir(P.SERVICO_CONFIGURAR)), db: Session = Depends(get_db)):
    s = db.scalar(select(Servico).where(Servico.codigo == codigo.upper()))
    if s is None:
        raise NaoEncontrado("Serviço não encontrado.")
    for k, v in dados.model_dump(exclude_none=True).items():
        setattr(s, k, v)
    auditoria.registrar(db, "servico.configurado", "servico", s.id, usuario_id=ator.usuario_id, detalhes=dados.model_dump(exclude_none=True))
    db.commit()
    return {"codigo": s.codigo, "disponibilidade": s.disponibilidade}


@admin.get("/parametros")
def parametros(_: Ator = Depends(exigir(P.PARAMETROS_CONFIGURAR)), db: Session = Depends(get_db)):
    return [{"chave": p.chave, "valor": p.valor, "descricao": p.descricao, "atualizado_em": p.atualizado_em.isoformat()}
            for p in db.scalars(select(ParametroAplicacao).order_by(ParametroAplicacao.chave))]


@admin.put("/parametros/{chave}")
def atualizar_parametro(chave: str, valor: dict, ator: Ator = Depends(exigir(P.PARAMETROS_CONFIGURAR)), db: Session = Depends(get_db)):
    p = db.get(ParametroAplicacao, chave)
    if p is None:
        raise NaoEncontrado("Parâmetro não encontrado.")
    p.valor, p.atualizado_por_id = valor, ator.usuario_id
    auditoria.registrar(db, "parametro.atualizado", "parametro", None, usuario_id=ator.usuario_id, detalhes={"chave": chave})
    db.commit()
    return {"chave": chave, "valor": valor}


@admin.get("/tarefas", summary="Monitoramento da fila de processamento")
def tarefas(_: Ator = Depends(exigir(P.PROCESSAMENTO_MONITORAR)), db: Session = Depends(get_db)):
    ts = db.scalars(select(TarefaProcessamento).order_by(TarefaProcessamento.criado_em.desc()).limit(100)).all()
    return [{"id": str(t.id), "tipo": t.tipo, "situacao": t.situacao, "tentativas": t.tentativas, "max_tentativas": t.max_tentativas,
             "ultimo_erro": t.ultimo_erro, "etapa_atual": t.etapa_atual, "criado_em": t.criado_em.isoformat(),
             "concluida_em": t.concluida_em.isoformat() if t.concluida_em else None} for t in ts]


@admin.post("/tarefas/retomar", summary="Retoma tarefas pendentes/travadas")
def retomar(ator: Ator = Depends(exigir(P.PROCESSAMENTO_MONITORAR)), db: Session = Depends(get_db)):
    from app.workers import fila

    ids = fila.retomar()
    auditoria.registrar(db, "tarefas.retomadas", "tarefa", None, usuario_id=ator.usuario_id, detalhes={"quantidade": len(ids)})
    db.commit()
    return {"retomadas": ids}
