"""Cobertura dirigida: rate limit no Redis, integração n8n (emitir/callbacks) e provedores de LLM/embeddings.

Usa stubs locais (sem rede): injeta clientes falsos de Redis/OpenAI/Ollama e um Agent falso, para exercitar
os ramos de provedor sem custo nem dependência externa. Complementa test_seguranca (unidades de PII/injeção).
"""

import uuid

import pytest

from app.ai import embeddings, llm
from app.core.config import get_settings
from app.core.errors import LimiteExcedido
from app.integracoes import n8n
from app.security import ratelimit


# ---------------------------------------------------------------- rate limit (Redis)
class _FakeRedis:
    def __init__(self):
        self.store: dict = {}
        self.ttls: dict = {}

    def incr(self, k):
        self.store[k] = self.store.get(k, 0) + 1
        return self.store[k]

    def ttl(self, k):
        return self.ttls.get(k, 100)

    def expire(self, k, s):
        self.ttls[k] = s


def test_rate_limit_caminho_redis(monkeypatch):
    fake = _FakeRedis()
    monkeypatch.setattr(ratelimit, "_redis", lambda: fake)
    chave = f"teste:{uuid.uuid4()}"
    for _ in range(3):
        ratelimit.verificar(chave, 3, 60)
    with pytest.raises(LimiteExcedido):
        ratelimit.verificar(chave, 3, 60)
    assert any(k.startswith("rl:teste:") for k in fake.store)  # usou o bucket do Redis


def test_rate_limit_redis_falha_cai_para_memoria(monkeypatch):
    class _Quebrado:
        def incr(self, k):
            raise RuntimeError("redis fora do ar")

    monkeypatch.setattr(ratelimit, "_redis", lambda: _Quebrado())
    chave = f"teste:{uuid.uuid4()}"
    for _ in range(2):
        ratelimit.verificar(chave, 2, 60)  # memória assume sem derrubar
    with pytest.raises(LimiteExcedido):
        ratelimit.verificar(chave, 2, 60)


# ---------------------------------------------------------------- n8n (saída e segredo)
def test_n8n_secret_valido_tempo_constante(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "n8n_secret", "segredo-forte-123")
    assert n8n.secret_valido("segredo-forte-123")
    assert not n8n.secret_valido("errado")
    assert not n8n.secret_valido(None)
    monkeypatch.setattr(s, "n8n_secret", "")
    assert not n8n.secret_valido("qualquer")  # sem segredo configurado


def test_n8n_enviar_best_effort(monkeypatch):
    chamadas = []
    monkeypatch.setattr(n8n.httpx, "post", lambda url, **kw: chamadas.append((url, kw)))
    n8n._enviar("http://n8n/webhook/evt", {"a": 1}, "seg", 2.0)
    assert chamadas and chamadas[0][0].endswith("/evt")
    assert chamadas[0][1]["headers"][n8n.HEADER_SECRET] == "seg"

    def _boom(url, **kw):
        raise RuntimeError("timeout")

    monkeypatch.setattr(n8n.httpx, "post", _boom)
    n8n._enviar("http://n8n/webhook/evt", {}, None, 1.0)  # não pode levantar


def test_n8n_emitir_desabilitado_e_habilitado(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "n8n_habilitado", False)
    enviados = []
    monkeypatch.setattr(n8n, "_enviar", lambda *a: enviados.append(a))
    n8n.emitir("nova-solicitacao", {"protocolo": "X"})
    assert enviados == []  # no-op quando desabilitado

    class _SyncThread:
        def __init__(self, target, args, daemon=None):
            self.target, self.args = target, args

        def start(self):
            self.target(*self.args)

    monkeypatch.setattr(s, "n8n_habilitado", True)
    monkeypatch.setattr(s, "n8n_webhook_base", "http://n8n:5678/webhook")
    monkeypatch.setattr(n8n.threading, "Thread", _SyncThread)
    n8n.emitir("mudanca-situacao", {"protocolo": "MTP-1", "situacao": "em_analise"})
    assert enviados and enviados[0][0].endswith("/mudanca-situacao")
    corpo = enviados[0][1]
    assert corpo["evento"] == "mudanca-situacao" and "protocolo" in corpo


# ---------------------------------------------------------------- callbacks n8n (proteção por segredo)
def test_callback_sem_segredo_401(client):
    r = client.get("/api/v1/integracoes/n8n/pendencias-vencidas")
    assert r.status_code == 401
    r2 = client.get("/api/v1/integracoes/n8n/relatorio-resumo")
    assert r2.status_code == 401


def test_callback_com_segredo_valido(client, monkeypatch):
    monkeypatch.setattr(n8n, "secret_valido", lambda v: v == "ok-seg")
    h = {"X-MTPrev-Secret": "ok-seg"}
    r = client.get("/api/v1/integracoes/n8n/pendencias-vencidas?dias=3", headers=h)
    assert r.status_code == 200
    assert {"dias", "total", "itens"} <= set(r.json())
    r2 = client.get("/api/v1/integracoes/n8n/relatorio-resumo", headers=h)
    assert r2.status_code == 200 and "indicadores" in r2.json()


# ---------------------------------------------------------------- LLM (provedores e execução)
def test_llm_disponivel_por_provedor(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "llm_provedor", "openai")
    monkeypatch.setattr(s, "openai_api_key", "")
    assert not llm.disponivel()
    monkeypatch.setattr(s, "openai_api_key", "sk-falsa")
    assert llm.disponivel() and llm.nome_modelo().startswith("openai:")
    monkeypatch.setattr(s, "llm_provedor", "ollama")
    assert llm.disponivel()
    monkeypatch.setattr(s, "llm_provedor", "nenhum")
    assert not llm.disponivel() and llm.nome_modelo() == "extrativo-deterministico-v1"


def test_llm_criar_modelo_openai_e_ollama(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "llm_provedor", "openai")
    monkeypatch.setattr(s, "openai_api_key", "sk-falsa")
    assert type(llm.criar_modelo()).__name__ == "OpenAIChat"
    monkeypatch.setattr(s, "llm_provedor", "ollama")
    assert type(llm.criar_modelo()).__name__ == "Ollama"


def test_llm_executar_agente_metricas_e_erro(monkeypatch):
    import agno.agent as agno_agent

    estado = {"status": "completed"}

    class _Metrics:
        input_tokens = 1000
        output_tokens = 500

    class _Result:
        content = "resposta"
        metrics = _Metrics()

        @property
        def status(self):
            return estado["status"]

    class _FakeAgent:
        def __init__(self, **kw):
            pass

        def run(self, entrada, session_id=None, user_id=None):
            return _Result()

    s = get_settings()
    monkeypatch.setattr(s, "llm_modelo", "gpt-4.1")
    monkeypatch.setattr(llm, "criar_modelo", lambda: None)
    monkeypatch.setattr(agno_agent, "Agent", _FakeAgent)

    out = llm.executar_agente("t", ["instr"], "entrada")
    assert out.tokens_entrada == 1000 and out.tokens_saida == 500
    assert out.custo_estimado_usd == round(1000 / 1e6 * 2.0 + 500 / 1e6 * 8.0, 6)

    estado["status"] = "error: falha"
    with pytest.raises(RuntimeError):
        llm.executar_agente("t", ["instr"], "entrada")


# ---------------------------------------------------------------- embeddings (provedores externos)
def test_embeddings_openai_stub(monkeypatch):
    import openai

    s = get_settings()
    monkeypatch.setattr(s, "embeddings_provedor", "openai")
    dim = s.embeddings_dimensao

    class _Item:
        def __init__(self, v):
            self.embedding = v

    class _Resp:
        def __init__(self, n):
            self.data = [_Item([0.1] * dim) for _ in range(n)]

    class _Emb:
        def create(self, model, input, dimensions):
            return _Resp(len(input))

    class _Cli:
        def __init__(self, **kw):
            self.embeddings = _Emb()

    monkeypatch.setattr(openai, "OpenAI", lambda **kw: _Cli())
    vs = embeddings.gerar(["a", "b", "c"])
    assert len(vs) == 3 and len(vs[0]) == dim


def test_embeddings_ollama_valida_dimensao(monkeypatch):
    import ollama

    s = get_settings()
    monkeypatch.setattr(s, "embeddings_provedor", "ollama")
    dim = s.embeddings_dimensao

    class _Cli:
        def __init__(self, **kw):
            pass

        def embed(self, model, input):
            return {"embeddings": [[0.0] * dim for _ in input]}

    monkeypatch.setattr(ollama, "Client", lambda **kw: _Cli())
    assert len(embeddings.gerar(["x"])[0]) == dim

    class _CliErrado:
        def __init__(self, **kw):
            pass

        def embed(self, model, input):
            return {"embeddings": [[0.0] * (dim + 1) for _ in input]}

    monkeypatch.setattr(ollama, "Client", lambda **kw: _CliErrado())
    with pytest.raises(ValueError):
        embeddings.gerar(["x"])
