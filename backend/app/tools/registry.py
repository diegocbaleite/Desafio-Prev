"""Registro de ferramentas do agente: contrato de entrada/saída, permissões, timeout, retries e auditoria.

Toda chamada — feita pelo orquestrador determinístico ou por um agente Agno (LLM) — passa por
`Registro.executar`, que valida a entrada, confere se o "papel" do chamador pode usar a ferramenta,
aplica limite de chamadas, timeout e novas tentativas com backoff, e grava execucoes_ferramentas.
NÃO existe ferramenta de aprovação: o agente não pode aprovar as próprias respostas.
"""

from __future__ import annotations

import logging
import time
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturoTimeout
from dataclasses import dataclass, field

from pydantic import BaseModel, ValidationError
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ErroAplicacao
from app.models.auditoria import ExecucaoFerramenta
from app.security.contexto import Ator
from app.security.pii import mascarar_estrutura

log = logging.getLogger("mtprev.tools")


class ErroTransitorio(Exception):
    """Falha temporária (rede, provedor, banco) — elegível a nova tentativa."""


class LimiteChamadas(ErroAplicacao):
    codigo = "limite_chamadas_agente"


class FerramentaNaoPermitida(ErroAplicacao):
    status_code = 403
    codigo = "ferramenta_nao_permitida"


@dataclass
class ContextoFerramenta:
    db: Session
    ator: Ator  # usuário em nome de quem a ferramenta age (autorização por objeto) ou sistema
    papel: str  # orquestrador | chat | gerencial
    execucao_id: uuid.UUID | None = None
    max_chamadas: int = field(default_factory=lambda: get_settings().agente_max_chamadas)
    chamadas: int = 0
    tokens_entrada: int = 0
    tokens_saida: int = 0
    custo_usd: float = 0.0
    fontes: list[dict] = field(default_factory=list)


@dataclass(frozen=True)
class Ferramenta:
    nome: str
    descricao: str
    entrada: type[BaseModel]
    saida: type[BaseModel]
    papeis: frozenset[str]
    funcao: Callable[[ContextoFerramenta, BaseModel], BaseModel]
    transitorias: tuple[type[Exception], ...] = (ErroTransitorio, OperationalError, TimeoutError)
    usa_banco_em_thread: bool = False


class Registro:
    def __init__(self) -> None:
        self._f: dict[str, Ferramenta] = {}

    def registrar(self, f: Ferramenta) -> None:
        if f.nome in self._f:
            raise ValueError(f"Ferramenta duplicada: {f.nome}")
        if "aprov" in f.nome:
            raise ValueError("Ferramentas de aprovação são proibidas no agente.")
        self._f[f.nome] = f

    def get(self, nome: str) -> Ferramenta:
        return self._f[nome]

    def listar(self, papel: str | None = None) -> list[Ferramenta]:
        return [f for f in self._f.values() if papel is None or papel in f.papeis]

    def executar(self, ctx: ContextoFerramenta, nome: str, entrada: dict | BaseModel) -> BaseModel:
        s = get_settings()
        f = self._f.get(nome)
        if f is None:
            raise FerramentaNaoPermitida(f"Ferramenta desconhecida: {nome}")
        if ctx.papel not in f.papeis:
            raise FerramentaNaoPermitida(f"O papel '{ctx.papel}' não pode usar a ferramenta '{nome}'.")
        if ctx.chamadas >= ctx.max_chamadas:
            raise LimiteChamadas(f"Limite de {ctx.max_chamadas} chamadas de ferramentas por execução atingido.")
        ctx.chamadas += 1
        try:
            dados = entrada if isinstance(entrada, f.entrada) else f.entrada.model_validate(
                entrada.model_dump() if isinstance(entrada, BaseModel) else entrada)
        except ValidationError as e:
            self._registrar(ctx, f, entrada, None, False, f"entrada inválida: {e.errors()[:3]}", 1, 0)
            raise ErroAplicacao(f"Entrada inválida para {nome}.", {"erros": e.errors()[:5]}) from e
        tentativa, inicio = 0, time.perf_counter()
        while True:
            tentativa += 1
            try:
                saida = self._com_timeout(f, ctx, dados, s.agente_timeout_ferramenta_s)
                saida = f.saida.model_validate(saida.model_dump() if isinstance(saida, BaseModel) else saida)
                self._registrar(ctx, f, dados, saida, True, None, tentativa, inicio)
                return saida
            except f.transitorias as e:
                if tentativa >= s.agente_max_tentativas:
                    self._registrar(ctx, f, dados, None, False, f"{type(e).__name__}: {str(e)[:300]}", tentativa, inicio)
                    raise ErroTransitorio(f"Ferramenta {nome} falhou após {tentativa} tentativas.") from e
                espera = s.agente_backoff_base_s * (2 ** (tentativa - 1))
                log.warning("retry ferramenta=%s tentativa=%s espera=%.2fs", nome, tentativa, espera)
                if isinstance(e, OperationalError):
                    try:
                        ctx.db.rollback()
                    except Exception:
                        log.exception("falha no rollback antes do retry de %s", nome)
                time.sleep(espera)
            except Exception as e:
                self._registrar(ctx, f, dados, None, False, f"{type(e).__name__}: {str(e)[:300]}", tentativa, inicio)
                raise

    @staticmethod
    def _com_timeout(f: Ferramenta, ctx: ContextoFerramenta, dados: BaseModel, timeout: int) -> BaseModel:
        if not f.usa_banco_em_thread:
            # Ferramentas que usam a sessão do banco executam na thread atual (Session não é thread-safe);
            # o timeout delas é garantido por statement_timeout/limites dos provedores.
            return f.funcao(ctx, dados)
        with ThreadPoolExecutor(max_workers=1) as ex:
            fut = ex.submit(f.funcao, ctx, dados)
            try:
                return fut.result(timeout=timeout)
            except FuturoTimeout as e:
                raise TimeoutError(f"Ferramenta {f.nome} excedeu {timeout}s.") from e

    @staticmethod
    def _registrar(ctx: ContextoFerramenta, f: Ferramenta, entrada, saida, sucesso: bool, erro: str | None,
                   tentativas: int, inicio: float) -> None:
        if ctx.execucao_id is None:
            return
        def resumo(obj) -> dict | None:
            if obj is None:
                return None
            d = obj.model_dump(mode="json") if isinstance(obj, BaseModel) else dict(obj)
            texto = str(d)
            return mascarar_estrutura(d) if len(texto) < 4000 else {"resumo": mascarar_estrutura(texto[:3500]) + "…"}
        ctx.db.add(ExecucaoFerramenta(execucao_id=ctx.execucao_id, ferramenta=f.nome, ordem=ctx.chamadas,
                                      entrada_resumo=resumo(entrada), saida_resumo=resumo(saida), sucesso=sucesso,
                                      erro=erro, tentativas=tentativas,
                                      duracao_ms=int((time.perf_counter() - inicio) * 1000) if inicio else 0))
        ctx.db.flush()


REGISTRO = Registro()
