# MTPrev Digital — imagem do backend (API, worker e beat).
# Contexto de build: raiz do repositório (para incluir data/catalogo). Ver docker-compose.yml.
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/data/modelos

# OCR de PDFs digitalizados e imagens (RF03): Tesseract com idioma português.
RUN apt-get update \
 && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-por \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Dependências fixadas lidas do pyproject (inclui o extra "audio": transcrição local com faster-whisper).
COPY backend/pyproject.toml ./
RUN python -c "import tomllib; p = tomllib.load(open('pyproject.toml', 'rb'))['project']; \
print('\n'.join(p['dependencies'] + p['optional-dependencies']['audio']))" > /tmp/requisitos.txt \
 && pip install -r /tmp/requisitos.txt \
 && rm /tmp/requisitos.txt

COPY backend/alembic.ini ./
COPY backend/alembic ./alembic
COPY backend/app ./app
COPY backend/scripts ./scripts
COPY data/catalogo ./data/catalogo

# Usuário sem privilégios; armazenamento de anexos e cache de modelos em volumes.
RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin mtprev \
 && mkdir -p /data/storage /data/modelos \
 && chown -R mtprev:mtprev /data
USER mtprev

EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers"]
