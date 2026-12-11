"""Pipeline do robô de solidez bancária e coleta IF.data, com fetchers injetados (sem rede).

Reusa o contrato sintético de test_ifdata_portal para cobrir coletar/persistência/orquestração sem
chamar o Banco Central.
"""
from datetime import date

import httpx

from app.services import ifdata_portal as portal
from app.services import robo_bancos


def _sintetico():
    cadastro = [{"c0": "100000001", "c33": "C0000001", "c2": "Banco Fictício - Prudencial", "c3": "b1",
                 "c27": "U", "c32": "S1", "c10": "MT"}]
    individuais = [{"c26": "U", "c3": "b1"}]
    infos = [{"id": 11, "n": "Ativo Total", "a": 1, "lid": 111},
             {"id": 12, "n": "Patrimônio Líquido", "a": 1, "lid": 112},
             {"id": 13, "n": "Lucro Líquido", "a": 1, "lid": 113},
             {"id": 14, "n": "Índice de Basileia", "a": 5, "lid": 114}]
    data = {"dt": 202606, "files": [
        {"f": "p/cadastro202606_1009.json"},
        {"f": "p/cadastro202606_1006.json"},
        {"f": "p/info202606.json"},
        {"f": "p/dados202606_1.json"},
        {"f": "p/dados202606_5.json"},
        {"f": "p/trel.json", "trel": {"n": "Resumo", "s": [{"id": 1009}], "c": [{"ifd": i["id"]} for i in infos]}}]}
    areas = {1: {"values": [{"e": 100000001, "v": [{"i": 111, "v": 1e12}, {"i": 112, "v": 1e11}, {"i": 113, "v": 1e10}]}]},
             5: {"values": [{"e": 100000001, "v": [{"i": 114, "v": 0.18}]}]}}
    conteudo = {"p/cadastro202606_1009.json": cadastro, "p/cadastro202606_1006.json": individuais,
                "p/info202606.json": infos, "p/dados202606_1.json": areas[1], "p/dados202606_5.json": areas[5]}
    return data, conteudo


def _fetcher(data, conteudo):
    def obter(cliente, url, params=None):
        if url.endswith("relatorios2025a2030"):
            return [data]
        if url.endswith("/arquivos"):
            return conteudo[params["nomeArquivo"]]
        raise AssertionError(f"URL inesperada: {url}")
    return obter


def test_ifdata_coletar_end_to_end():
    data, conteudo = _sintetico()
    bruto = portal.coletar(None, _fetcher(data, conteudo), date(2026, 12, 11), robo_bancos.COLUNAS)
    assert bruto["anomes"] == "202606" and bruto["canal_coleta"] == "portal_ifdata"
    assert bruto["resumo"] and any(linha["NomeColuna"].startswith("Ativo") for linha in bruto["resumo"])


def test_coluna_e_percentis():
    assert robo_bancos._coluna("Ativo Total ajustado") == "ativo_total"
    assert robo_bancos._coluna("Coluna desconhecida") is None
    pct = robo_bancos._percentis({"a": 10.0, "b": 10.0, "c": 30.0}, maior=True)
    assert pct["c"] == 1.0 and pct["a"] == pct["b"]  # empate recebe a média das posições


def test_serie_sgs_sucesso_e_falha(monkeypatch):
    monkeypatch.setattr(robo_bancos, "_get_json", lambda c, url, params=None: [{"data": "01/12/2026", "valor": "11.25"}])
    assert robo_bancos._serie_sgs(None, 432) == {"data": "01/12/2026", "valor": 11.25}

    def _boom(c, url, params=None):
        raise httpx.ConnectError("sem rede")

    monkeypatch.setattr(robo_bancos, "_get_json", _boom)
    assert robo_bancos._serie_sgs(None, 432) is None  # contexto opcional não derruba


def test_coletar_combina_contexto_sgs(monkeypatch):
    data, conteudo = _sintetico()
    bruto_portal = portal.coletar(None, _fetcher(data, conteudo), date(2026, 12, 11), robo_bancos.COLUNAS)
    monkeypatch.setattr(portal, "coletar", lambda *a, **k: bruto_portal)
    monkeypatch.setattr(robo_bancos, "_serie_sgs", lambda c, s: {"data": "01/12/2026", "valor": 11.25} if s == 432 else None)
    out = robo_bancos.coletar(date(2026, 12, 11))
    assert out["canal_coleta"] == "portal_ifdata" and out["selic_meta"]["valor"] == 11.25


def test_atualizar_persiste_e_ultimo_le(monkeypatch):
    data, conteudo = _sintetico()
    bruto = portal.coletar(None, _fetcher(data, conteudo), date(2026, 12, 11), robo_bancos.COLUNAS)
    bruto = {**bruto, "selic_meta": None, "ipca_12m": None}
    monkeypatch.setattr(robo_bancos, "coletar", lambda: bruto)
    r = robo_bancos.atualizar()
    assert r["origem"] == "bcb" and r["total_bancos"] >= 1
    lido = robo_bancos.ultimo()
    assert lido and lido["data_base"] == r["data_base"] and lido["origem"] == "bcb"


def test_iniciar_estado_e_erro(monkeypatch):
    class _SyncThread:
        def __init__(self, target, name=None, daemon=None):
            self.target = target

        def start(self):
            self.target()

    monkeypatch.setattr(robo_bancos.threading, "Thread", _SyncThread)

    # sucesso
    monkeypatch.setattr(robo_bancos, "atualizar", lambda: {"ok": True})
    iniciou, est = robo_bancos.iniciar()
    assert iniciou and est["executando"] is True
    assert robo_bancos.estado()["executando"] is False and robo_bancos.estado()["erro"] is None

    # falha de timeout vira mensagem amigável
    def _timeout():
        raise httpx.TimeoutException("estourou")

    monkeypatch.setattr(robo_bancos, "atualizar", _timeout)
    robo_bancos.iniciar()
    assert "tempo de espera" in robo_bancos.estado()["erro"]
