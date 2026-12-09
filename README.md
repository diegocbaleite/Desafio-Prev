# Desafio Final — Agente de IA com dados públicos do MTPREV

Base de conhecimento construída a partir das informações públicas do portal da
**Mato Grosso Previdência (MTPREV)** — <https://www.mtprev.mt.gov.br> — para alimentar
um agente de IA que responde perguntas sobre aposentadoria, pensão, transparência,
investimentos e serviços do órgão.

## Estrutura

```text
scripts/
  crawl_mtprev.py     # percorre o portal, salva as páginas e baixa os anexos
  extrair_texto.py    # converte PDFs/DOCX/XLSX em texto para o agente (RAG)
documentos_originais/ # arquivos originais publicados no site (PDF, DOCX, XLSX)
dados/
  paginas/            # texto de cada página do portal (Markdown, com URL de origem)
  indice.jsonl        # índice: cada página/documento com URL, página de origem e arquivo local
  texto/              # texto extraído dos documentos originais
```

## Resultado da coleta (dezembro de 2026)

| Item | Quantidade | Onde |
| --- | --- | --- |
| Páginas do portal | **4.272** | `dados/paginas/` |
| Documentos originais | **3.861** (3,6 GB) | `documentos_originais/` |
| Textos extraídos | **3.472** (189 MB) | `dados/texto/` |
| Documentos sem texto (escaneados / imagem) | **334** | lista em `dados/texto/_sem_texto.txt` — precisam de OCR |
| Documentos com erro de leitura | **55** | PDFs protegidos por senha (extratos bancários de investimentos) |

Tipos de documento: majoritariamente PDF, além de XLSX, DOCX e DOC.

## Como reproduzir

```bash
pip install -r requirements.txt
python scripts/crawl_mtprev.py      # coleta (retomável)
python scripts/extrair_texto.py     # extração de texto
```

## Tecnologias utilizadas

| Área | Tecnologias |
| --- | --- |
| Agentes de IA | **Agno** (framework de agentes), orquestrador e assistente **PrevIA** (`backend/app/agents/`) |
| Modelos de linguagem (LLM) | **OpenAI** ou **Ollama** local (ex.: `qwen2.5:7b`); modo extrativo sem LLM como alternativa |
| RAG | chunking, indexação, recuperação e geração com evidências (`backend/app/rag/`) |
| Embeddings e banco vetorial | OpenAI `text-embedding-3-small`, Ollama `nomic-embed-text` ou hash local; **PostgreSQL + pgvector** |
| Áudio | transcrição com **Whisper** (OpenAI) ou **faster-whisper** local |
| Processamento de documentos | **PyMuPDF**, **pdfplumber**, **pytesseract** (OCR), **python-docx**, **pandas**, **openpyxl** |
| Coleta de dados (crawler) | **requests**, **BeautifulSoup**, **pypdf** |
| Backend | **FastAPI**, SQLAlchemy, Alembic, **Celery + Redis**, JWT, Argon2 |
| Frontend | **React 19**, Vite, TypeScript, Tailwind CSS, React Query, Recharts, **VLibras**, QR Code |
| Infraestrutura e qualidade | **Docker Compose**, pytest, ruff, mypy, vitest |

## Fonte dos dados

Dados públicos coletados do portal oficial do MTPREV em dezembro de 2026.
Nenhum dado de área restrita (Portal do Segurado) foi coletado.

> **Atenção — dados pessoais (LGPD):** alguns documentos publicados pelo próprio portal
> (ex.: relatórios de eventos eSocial S-1207, editais e portarias) contêm CPFs de
> servidores e beneficiários — cerca de 180 arquivos. Esses dados não devem ser
> expostos nas respostas do agente.
