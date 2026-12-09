"""Transcrição de áudio com provedor configurável: faster-whisper (local), OpenAI Whisper ou nenhum."""

from __future__ import annotations

import io
import logging
import os
import tempfile
from functools import lru_cache

from app.core.config import get_settings
from app.processors.extracao import ResultadoExtracao, Trecho

log = logging.getLogger("mtprev.transcricao")


@lru_cache
def _modelo_local(nome: str):
    from faster_whisper import WhisperModel

    return WhisperModel(nome, device="cpu", compute_type="int8")


def provedor_disponivel() -> bool:
    s = get_settings()
    if s.transcricao_provedor == "faster_whisper":
        try:
            import faster_whisper  # noqa: F401

            return True
        except ImportError:
            return False
    return s.transcricao_provedor == "openai" and bool(s.openai_api_key)


def transcrever(conteudo: bytes, nome: str = "audio") -> ResultadoExtracao:
    s = get_settings()
    if not provedor_disponivel():
        return ResultadoExtracao(metodo="transcricao_indisponivel",
                                 erro="Transcrição de áudio indisponível neste ambiente (provedor não configurado).")
    if s.transcricao_provedor == "faster_whisper":
        sufixo = "." + (nome.rsplit(".", 1)[-1] if "." in nome else "wav")
        with tempfile.NamedTemporaryFile(suffix=sufixo, delete=False) as f:
            f.write(conteudo)
            caminho = f.name
        try:
            segmentos, info = _modelo_local(s.transcricao_modelo).transcribe(caminho, language="pt", vad_filter=True)
            res = ResultadoExtracao(metodo=f"faster_whisper:{s.transcricao_modelo}")
            for i, seg in enumerate(segmentos, start=1):
                if seg.text.strip():
                    res.trechos.append(Trecho("transcricao", seg.text.strip(), linha=i, metodo=res.metodo,
                                              campo=f"{seg.start:.1f}s-{seg.end:.1f}s"))
            if not res.trechos:
                res.erro = "Nenhuma fala reconhecida no áudio."
            return res
        finally:
            os.unlink(caminho)
    from openai import OpenAI

    cliente = OpenAI(api_key=s.openai_api_key, timeout=s.agente_timeout_ferramenta_s, max_retries=1)
    arquivo = io.BytesIO(conteudo)
    arquivo.name = nome
    texto = cliente.audio.transcriptions.create(model="whisper-1", file=arquivo, language="pt").text
    res = ResultadoExtracao(metodo="openai:whisper-1")
    if texto.strip():
        res.trechos.append(Trecho("transcricao", texto.strip(), linha=1, metodo=res.metodo))
    else:
        res.erro = "Nenhuma fala reconhecida no áudio."
    return res
