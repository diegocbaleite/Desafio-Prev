"""Validação estrutural e de contrato dos workflows n8n versionados.

Não executa o n8n (isso exige o serviço no ar); valida offline o que é verificável no JSON:
estrutura, conexões íntegras, gatilho único, e — nos workflows MTPREV.AI — o contrato de integração
(segredo compartilhado, chamada ao backend e identificador de execução rastreável).
"""

import json
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
BASE = sorted((RAIZ / "n8n" / "workflows").glob("*.json"))
AI = sorted((RAIZ / "n8n" / "workflows" / "ai").glob("*.json"))
TODOS = BASE + AI

TRIGGERS = {"n8n-nodes-base.webhook", "n8n-nodes-base.executeWorkflowTrigger",
            "n8n-nodes-base.scheduleTrigger", "n8n-nodes-base.cron", "n8n-nodes-base.manualTrigger"}


def _carregar(p: Path) -> dict:
    return json.loads(p.read_text(encoding="utf-8"))


def test_existem_todos_os_workflows():
    assert len(BASE) == 6, f"esperados 6 workflows base, achei {len(BASE)}"
    assert len(AI) == 13, f"esperados 13 workflows MTPREV.AI, achei {len(AI)}"


@pytest.mark.parametrize("p", TODOS, ids=lambda p: p.name)
def test_estrutura_basica(p):
    d = _carregar(p)  # JSON válido
    assert d.get("name"), f"{p.name} sem nome"
    nodes = d.get("nodes") or []
    assert nodes, f"{p.name} sem nós"
    nomes = [n["name"] for n in nodes]
    assert len(nomes) == len(set(nomes)), f"{p.name} tem nomes de nó duplicados"
    tipos = {n.get("type") for n in nodes}
    assert tipos & TRIGGERS, f"{p.name} não tem nó de gatilho"


@pytest.mark.parametrize("p", TODOS, ids=lambda p: p.name)
def test_conexoes_referenciam_nos_existentes(p):
    d = _carregar(p)
    nomes = {n["name"] for n in d.get("nodes", [])}
    for origem, saidas in (d.get("connections") or {}).items():
        assert origem in nomes, f"{p.name}: conexão parte de nó inexistente {origem!r}"
        for grupo in saidas.get("main", []):
            for lig in grupo:
                assert lig["node"] in nomes, f"{p.name}: conexão aponta para nó inexistente {lig['node']!r}"


@pytest.mark.parametrize("p", AI, ids=lambda p: p.name)
def test_contrato_integracao_ai(p):
    """Contrato comum a todo workflow AI + o específico conforme o papel (orquestrador x capacidade)."""
    d = _carregar(p)
    nodes = d.get("nodes", [])
    tipos = [n.get("type") for n in nodes]
    blob = json.dumps(d, ensure_ascii=False)

    # Comum: entrada por webhook, segredo compartilhado e identificador de execução rastreável.
    assert "n8n-nodes-base.webhook" in tipos, f"{p.name}: sem webhook de entrada"
    assert "MTPREV_SECRET" in blob, f"{p.name}: não referencia o segredo compartilhado"
    assert "$execution.id" in blob, f"{p.name}: não propaga identificador de execução rastreável"

    http = [n for n in nodes if n.get("type") == "n8n-nodes-base.httpRequest"]
    if http:
        # Workflow de capacidade/operação: chama o backend Python com o header de segredo e retry/backoff.
        assert "x-mtprev-secret" in blob.lower(), f"{p.name}: não envia o header de segredo ao backend"
        assert "MTPREV_API_BASE" in blob, f"{p.name}: URL do backend não usa MTPREV_API_BASE"
        assert any(n.get("retryOnFail") and (n.get("maxTries") or 0) >= 2 for n in http), \
            f"{p.name}: chamada ao backend sem retry/backoff"
    else:
        # Orquestrador: distribui para os sub-workflows de capacidade (fan-out), sem chamar o backend direto.
        assert "executeWorkflow" in blob or "toolWorkflow" in blob, \
            f"{p.name}: sem chamada HTTP nem fan-out para sub-workflows"


@pytest.mark.parametrize("p", AI, ids=lambda p: p.name)
def test_ai_nao_persiste_dados_sensiveis(p):
    """Os workflows AI não devem salvar payloads de execução (podem conter conteúdo do cidadão)."""
    d = _carregar(p)
    s = d.get("settings", {})
    assert s.get("saveDataSuccessExecution", "none") == "none", f"{p.name}: salva dados de execução bem-sucedida"
    assert s.get("saveDataErrorExecution", "none") == "none", f"{p.name}: salva dados de execução com erro"
