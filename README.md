# Desafio Final — Agente de IA com dados públicos do MTPREV

Base de conhecimento construída a partir das informações públicas do portal da
**Mato Grosso Previdência (MTPREV)** — <https://www.mtprev.mt.gov.br> — para alimentar
um agente de IA que responde perguntas sobre aposentadoria, pensão, transparência,
investimentos e serviços do órgão.

## Documentação do projeto

Toda a documentação exigida pelo enunciado está em [`docs/`](docs/README.md):

| Documento | Conteúdo |
| --- | --- |
| [Ficha de contexto e regras de negócio](docs/01-ficha-de-contexto.md) | Órgão, situação-problema, serviços MTP01–MTP10, regras, responsável humano e indicadores |
| [Arquitetura](docs/02-arquitetura.md) | Componentes, banco, fluxo, estados e segurança |
| [Agente TchapIA (PEAS)](docs/03-agente-tchapia.md) | Quadro PEAS, ferramentas, limites, falhas e auditoria |
| [Contrato de dados](docs/04-contrato-de-dados.md) | Dicionário de resposta, resposta pública e JSON Schema |
| [Acervo e indexação](docs/05-acervo-e-indexacao.md) | Origem, inventário e como indexar |
| [Matriz de testes](docs/06-matriz-de-testes.md) | Requisitos × testes, evidências e gabarito de demonstração |
| [Relatório técnico](docs/07-relatorio-tecnico.md) | Limitações, custos, riscos, robô de bancos e painel atuarial |
| [Exemplos reais](docs/exemplos/README.md) | Dicionário, minutas, decisões, respostas, dashboard e logs |

## Estrutura

```text
scripts/
  crawl_mtprev.py     # percorre o portal, salva as páginas e baixa os anexos
  extrair_texto.py    # converte PDFs/DOCX/XLSX em texto para o agente (RAG)
  classificar_documentos.py  # agrupa os documentos por tema/tipo -> dados/classificacao_documentos.xlsx
documentos_originais/ # arquivos originais publicados no site (PDF, DOCX, XLSX)
documentos_mtp/       # 344 documentos ligados aos serviços MTP01–MTP10, em alta/ media/ baixa/
                      # (manifesto.csv guarda o caminho original e os serviços de cada arquivo)
dados/
  paginas/            # texto de cada página do portal (Markdown, com URL de origem)
  indice.jsonl        # índice: cada página/documento com URL, página de origem e arquivo local
  texto/              # texto extraído dos documentos originais
  classificacao_documentos.xlsx  # grupos, subgrupos e inventário para decidir o que manter/excluir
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

## Como executar a plataforma (MTPrev Digital)

Pré-requisitos: **Docker** (com Docker Compose). Para rodar em modo desenvolvimento,
também **Python 3.12** e **Node.js 24**.

### Opção 1 — tudo no Docker

```bash
cp .env.example .env               # ajuste JWT_SEGREDO e, se quiser, o provedor de IA
docker compose up --build -d
```

| Serviço | Endereço |
| --- | --- |
| Portal (frontend) | <http://localhost:8080> |
| API | <http://localhost:8000> — documentação em <http://localhost:8000/docs> |

Na primeira subida a API aplica as migrações e cria os usuários de demonstração e o
acervo (`scripts/seed.py`). Para parar: `docker compose down`.

### Opção 2 — desenvolvimento local (hot reload)

1. Suba só o PostgreSQL e o Redis (portas `15432` e `16379` em `127.0.0.1`):

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d db redis
   ```

2. Backend (em um terminal):

   ```bash
   python -m venv .venv                              # Python 3.12
   cd backend
   # instala as dependências listadas no pyproject.toml (Linux/macOS: ../.venv/bin/python)
   ../.venv/Scripts/python -c "import tomllib; p = tomllib.load(open('pyproject.toml', 'rb'))['project']; print('\n'.join(p['dependencies'] + p['optional-dependencies']['dev']))" > requisitos.txt
   ../.venv/Scripts/python -m pip install -r requisitos.txt
   export DATABASE_URL="postgresql+psycopg://mtprev:mtprev@127.0.0.1:15432/mtprev"
   export REDIS_URL="redis://127.0.0.1:16379/0"
   export CELERY_EAGER=true                          # executa as tarefas sem worker Celery
   ../.venv/Scripts/python -m alembic upgrade head
   ../.venv/Scripts/python -m scripts.seed
   ../.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
   ```

   Use os mesmos usuário/senha/banco definidos no `.env` (`POSTGRES_*`).
   No PowerShell, troque `export VAR=valor` por `$env:VAR = "valor"`.

3. Frontend (em outro terminal):

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   Acesse <http://localhost:5173> — as chamadas a `/api` são encaminhadas para a API na porta 8000.

### Usuários de demonstração

Usuários fictícios criados pelo seed. A senha padrão vem de `SEED_SENHA_DEMO` no `.env`
(se você alterar essa variável, use a nova senha):

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Cidadão | `cidadao@demo.mtprev.example` | `Demo@MTPrev2026` |
| Analista | `analista@demo.mtprev.example` | `Demo@MTPrev2026` |
| Revisor | `revisor@demo.mtprev.example` | `Demo@MTPrev2026` |
| Gestor (painel) | `gestor@demo.mtprev.example` | `Demo@MTPrev2026` |
| Administrador | `admin@demo.mtprev.example` | `Demo@MTPrev2026` |

> Essas contas são só para demonstração. Em produção, troque `SEED_SENHA_DEMO` ou desative os usuários de demonstração.

### Inteligência artificial (opcional)

Por padrão (`LLM_PROVEDOR=nenhum`, `EMBEDDINGS_PROVEDOR=hash`) o TchapIA funciona sem
nenhum modelo externo, em modo extrativo. Para usar um LLM, ajuste no `.env`:

- **OpenAI:** `LLM_PROVEDOR=openai` e `OPENAI_API_KEY=...`
- **Ollama local:** `LLM_PROVEDOR=ollama`, `LLM_MODELO=qwen2.5:7b` e `ollama pull qwen2.5:7b`

Ao trocar o provedor de embeddings, reindexe o acervo.

### Testes

Os testes do backend usam um PostgreSQL real: suba antes o banco (passo 1 da opção 2).

```bash
cd backend && ../.venv/Scripts/python -m pytest              # 150 testes, cobertura de 88%
cd backend && ../.venv/Scripts/python -m pytest tests/gerar_exemplos.py --no-cov   # regenera docs/exemplos/
cd frontend && npm test
```

Evidências da última execução: [`docs/evidencias/`](docs/evidencias/).

## Como reproduzir a coleta de dados

```bash
pip install -r requirements.txt
python scripts/crawl_mtprev.py      # coleta (retomável)
python scripts/extrair_texto.py     # extração de texto
```

## Tecnologias utilizadas

| Área | Tecnologias |
| --- | --- |
| Agentes de IA | **Agno** (framework de agentes), orquestrador e assistente **TchapIA** (`backend/app/agents/`) |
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
