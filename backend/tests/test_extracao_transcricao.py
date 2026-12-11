"""Ramos ainda não cobertos de extração e a transcrição de áudio (com stubs dos deps pesados).

Áudio e OpenAI são injetados por stub local (sem baixar modelo nem chamar rede): exercita o fluxo real
de `transcrever` e a seleção de provedor, mantendo o teste determinístico e offline.
"""

from app.ai import transcricao
from app.core.config import get_settings
from app.processors import extracao


# ---------------------------------------------------------------- extração: ramos de borda
def test_extrair_formato_nao_suportado():
    r = extracao.extrair("zip", b"qualquer")
    assert r.erro and "não suportado" in r.erro.lower()


def test_extrair_imagem_sem_ocr(monkeypatch):
    monkeypatch.setattr(extracao, "tesseract_disponivel", lambda: False)
    r = extracao.extrair("imagem", b"\x89PNG\r\n")
    assert r.erro and "OCR indispon" in r.erro


def test_extrair_texto_puro_vazio_e_com_conteudo():
    assert extracao.extrair("texto", b"   \n   \n").erro
    r = extracao.extrair("texto", "linha 1\nlinha 2".encode("latin-1"))
    assert [t.texto for t in r.trechos] == ["linha 1", "linha 2"]


def test_extrair_csv_sniff_falha_usa_excel_e_marca_vazios():
    # Uma coluna só: o Sniffer falha em achar delimitador e cai para o dialeto excel.
    r = extracao.extrair("csv", b"nome\nAna\n")
    assert r.metodo == "csv" and any("Ana" in t.texto for t in r.trechos)


def test_extrair_json_vazio():
    r = extracao.extrair("json", b"{}")
    assert r.erro == "JSON sem dados."


def test_extrair_dispatch_audio(monkeypatch):
    monkeypatch.setattr(transcricao, "provedor_disponivel", lambda: False)
    r = extracao.extrair("audio", b"RIFF....", nome="voz.wav")
    assert r.metodo == "transcricao_indisponivel" and r.erro


# ---------------------------------------------------------------- transcrição: seleção de provedor
def test_provedor_disponivel_por_configuracao(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "transcricao_provedor", "nenhum")
    assert not transcricao.provedor_disponivel()
    monkeypatch.setattr(s, "transcricao_provedor", "openai")
    monkeypatch.setattr(s, "openai_api_key", "")
    assert not transcricao.provedor_disponivel()
    monkeypatch.setattr(s, "openai_api_key", "sk-falsa")
    assert transcricao.provedor_disponivel()


def test_transcrever_indisponivel(monkeypatch):
    monkeypatch.setattr(transcricao, "provedor_disponivel", lambda: False)
    r = transcricao.transcrever(b"audio", "a.wav")
    assert r.metodo == "transcricao_indisponivel" and r.erro


def test_transcrever_openai_stub(monkeypatch):
    import openai

    s = get_settings()
    monkeypatch.setattr(transcricao, "provedor_disponivel", lambda: True)
    monkeypatch.setattr(s, "transcricao_provedor", "openai")
    monkeypatch.setattr(s, "openai_api_key", "sk-falsa")

    class _Tx:
        text = "Bom dia, quero me aposentar."

    class _Audio:
        class transcriptions:
            @staticmethod
            def create(model, file, language):
                return _Tx()

    class _Cli:
        def __init__(self, **kw):
            self.audio = _Audio()

    monkeypatch.setattr(openai, "OpenAI", lambda **kw: _Cli())
    r = transcricao.transcrever(b"bytes-de-audio", "voz.mp3")
    assert r.metodo == "openai:whisper-1" and "aposentar" in r.texto


def test_transcrever_faster_whisper_stub(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(transcricao, "provedor_disponivel", lambda: True)
    monkeypatch.setattr(s, "transcricao_provedor", "faster_whisper")
    monkeypatch.setattr(s, "transcricao_modelo", "small")

    class _Seg:
        def __init__(self, text, a, b):
            self.text, self.start, self.end = text, a, b

    class _Modelo:
        def transcribe(self, caminho, language, vad_filter):
            return ([_Seg("Quero averbar meu tempo.", 0.0, 2.5), _Seg("  ", 2.5, 3.0)], {"language": "pt"})

    monkeypatch.setattr(transcricao, "_modelo_local", lambda nome: _Modelo())
    r = transcricao.transcrever(b"bytes", "voz.ogg")
    assert r.metodo == "faster_whisper:small"
    assert len(r.trechos) == 1 and "averbar" in r.trechos[0].texto
    assert r.trechos[0].campo == "0.0s-2.5s"
