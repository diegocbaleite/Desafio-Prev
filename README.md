# MTPrev Inteligente — Plataforma Inteligente de Atendimento Previdenciário

> **Protótipo acadêmico (FIC_DEV).** Projeto não oficial, sem vínculo com a Mato Grosso
> Previdência. Usa apenas informações **públicas** do portal da autarquia e dados
> fictícios de demonstração.

Plataforma de atendimento previdenciário com assistente de IA (**TchapIA**) construída a
partir das informações públicas do portal da **Mato Grosso Previdência (MTPREV)** —
<https://www.mtprev.mt.gov.br>. O assistente responde dúvidas sobre aposentadoria, pensão,
transparência, investimentos e serviços do órgão com base em um acervo curado, e o portal
permite abrir e acompanhar solicitações dos cinco serviços de demonstração (**MTP01–MTP05**).

## Como usar o sistema

Com o sistema iniciado, abra **[http://localhost:8080](http://localhost:8080)**. Em desenvolvimento com Vite,
use **[http://localhost:5173](http://localhost:5173)**. O portal usa apenas dois perfis:

| Conta de demonstração | Acesso | O que faz |
| --- | --- | --- |
| **Cidadão — Diego Exemplo** | `diego@demo.mtprev.example` | Abre e acompanha seus pedidos, envia documentos e lê as respostas aprovadas |
| **Gestor (painel)** | `gestor@demo.mtprev.example` | Opera todo o painel, corrige, aprova e reprova pedidos e relatórios e gerencia usuários |

A senha de demonstração é definida por `SEED_SENHA_DEMO` no `.env`; no `.env.example`, o padrão é
`Demo@MTPrev2026`. Utilize apenas dados fictícios neste projeto acadêmico.

### Cidadão: abrir e acompanhar um pedido

1. Clique em **Entrar** e acesse a conta do Diego, ou clique em **Criar conta** para cadastrar outro cidadão.
2. Abra **Serviços**, escolha o serviço e clique em **Solicitar este serviço**.
3. Informe os dados do pedido, descreva a dúvida e anexe os documentos disponíveis, inclusive áudio. Se a demanda envolver outros serviços, marque as análises adicionais. Envie a solicitação.
4. Guarde o protocolo. Em **Minhas solicitações**, abra o pedido para consultar documentos, pendências e histórico.
5. Se a situação for **Aguardando complementação**, use **Complementar informações** ou **Enviar documentos**.
6. Quando aparecer **Aguardando aprovação do gestor**, aguarde a conferência humana.
7. Depois da aprovação, a situação muda para **Respondida**. Clique em **Ver resposta** para ler a orientação e suas fontes.

Cada cidadão vê somente os próprios pedidos e conversas. Podem ser cadastrados vários cidadãos.
O **Assistente TchapIA** esclarece dúvidas e consulta o andamento, mas não aprova pedidos.

### Gestor: onde fica a aprovação das solicitações

**Caminho: Entrar como Gestor → Painel → Aprovações → Solicitações → Revisar e aprovar.**

Link direto: **[Central de aprovações](http://localhost:8080/painel/aprovacoes)**.
O cartão **Aguardando aprovação**, na **Visão geral**, também abre essa central.

1. Na central, abra o pedido pelo botão **Revisar e aprovar**.
2. Confira a descrição e as pendências. Use **Documentos e dados** para ver anexos e campos extraídos.
3. Em **Conferência e fontes**, veja as verificações e os trechos dos documentos institucionais utilizados.
4. Na aba **Resposta**, leia o texto que o cidadão receberá. Use **Editar resposta** se precisar alterar a redação.
5. No bloco **Aprovação do gestor**, preencha a **Justificativa da decisão** com pelo menos 5 caracteres.
6. Clique em **Aprovar e enviar ao cidadão**. Essa ação registra a decisão e libera a versão aprovada no portal do cidadão.

O mesmo pedido pode ser aberto por **Painel → Solicitações**. A tela é única e apresenta as ações permitidas
para a situação atual, incluindo a aprovação; não é preciso trocar de perfil ou de tela de análise.

### Gestor: corrigir, reprovar ou retificar

| Ação | Onde usar | Resultado |
| --- | --- | --- |
| **Editar resposta** | Pedido → Resposta | Cria uma nova versão, que aguarda nova aprovação do gestor |
| **Solicitar correção** | Pedido → Aprovação do gestor | Mantém a resposta bloqueada e coloca o pedido em correção |
| **Reprovar resposta** | Pedido → Aprovação do gestor | Registra a reprovação e mantém a resposta indisponível ao cidadão |
| **Reprocessar pedido** | Cabeçalho do pedido | Refaz a análise após correção, reprovação ou falha; aguarde a atualização da tela |
| **Corrigir dado** | Pedido → Documentos e dados → Dados conferidos | Preserva o valor original e exige reprocessamento antes de editar ou aprovar a nova resposta |
| **Retificar resposta** | Pedido já respondido → Resposta | Invalida a resposta anterior e cria uma nova versão, que só fica disponível após outra aprovação |
| **Assumir pedido** | Cabeçalho do pedido | Define o gestor autenticado como responsável pelo acompanhamento |

Para corrigir uma resposta reprovada, o gestor pode editar o texto e aprovar a nova versão, ou reprocessar
o pedido. Toda aprovação usa a versão atual; uma tela desatualizada precisa ser recarregada antes da decisão.

### Gestor: aprovar relatórios e baixar o PDF

1. Abra **Painel → Relatórios → Novo relatório**, informe os filtros e solicite a geração.
2. Abra o relatório por **Painel → Aprovações → Relatórios**, ou pela própria lista de relatórios.
3. Leia o texto e confira os indicadores utilizados. Se necessário, use **Editar texto** e **Salvar nova versão**.
4. Preencha a justificativa e clique em **Aprovar e liberar PDF**.
5. Clique em **Baixar PDF**. Relatórios reprovados ou ainda não aprovados não podem ser baixados.

A edição precisa ser salva ou cancelada antes de aprovar. A aprovação do relatório é separada da
aprovação de cada solicitação e não libera respostas individuais.

### Gestor: cadastrar cidadãos e usar os demais menus

Em **Painel → Usuários → Novo usuário**, informe nome, e-mail, senha inicial e selecione **Cidadão**.
Repita o processo para cadastrar outras pessoas. Também é possível criar outra conta de **Gestor (painel)**.
O cadastro público sempre cria Cidadão; somente o gestor altera perfis pelo painel.

| Menu do painel | Para que serve |
| --- | --- |
| **Visão geral** | Atalhos para aprovar e indicadores do atendimento, com filtros, tabelas, gráficos e exportação |
| **Aprovações** | Pedidos e relatórios que aguardam uma decisão do gestor |
| **Central de IA · ao vivo** | MTPREV.AI, cinco ferramentas, eventos reais, fontes, resultados, pendências e workflows |
| **Solicitações** | Todos os pedidos; busca por protocolo, descrição ou nome do cidadão e filtros por serviço e situação |
| **Relatórios** | Gerar, consultar, editar e baixar relatórios aprovados |
| **Usuários** | Cadastrar pessoas, definir Cidadão/Gestor e ativar ou desativar contas |
| **Acervo (RAG)** | Cadastrar, autorizar e indexar fontes institucionais para o TchapIA |
| **Auditoria** | Conferir etapas, decisões e integridade do histórico |
| **Agente e operação** | Acompanhar execuções, falhas e processamento |
| **Serviços e parâmetros** | Configurar a disponibilidade dos serviços e os parâmetros do protótipo |
| **Gestão atuarial / Banco Central** | Painéis complementares de demonstração |

A tela pública do simulador e seu item no menu foram retirados. A simulação orientativa do serviço MTP02
permanece no fluxo de solicitações, com resposta sujeita à aprovação do gestor.
Endereços antigos de análise/revisão encaminham para a nova tela única do pedido.

Se uma sessão aberta antes da atualização ainda mostrar o menu antigo, recarregue a página com **Ctrl+F5**.
Se necessário, saia e entre novamente como Gestor para renovar as permissões exibidas.

### Central de Inteligência Artificial em tempo real

Entre como Gestor e abra **[Painel → Central de IA · ao vivo](http://localhost:8080/painel/inteligencia)**.
O **MTPREV.AI** seleciona ferramentas MTP01–MTP05 para a demanda, executa sub-workflows n8n e prepara
uma minuta. A central acompanha eventos reais por SSE, com memória isolada, RAG versionado e validação Python.
Use **Abrir pedido e revisão humana** para conferir e aprovar a versão apresentada.

Os 13 workflows novos são importados/publicados pelo Docker. Veja a [documentação da Central](docs/11-mtprev-ai-command-center.md)
e o [roteiro de sete cenários para a banca](docs/12-roteiro-banca-ai.md). Para preparar um pedido fictício com as cinco ferramentas:

```powershell
.\.venv\Scripts\python.exe scripts/demonstrar_ai.py --audio docs/demonstracao/diego-fala-sintetica.wav
```

O áudio fornecido é sintético. O script chama a API real, coleta evidências e **deixa a aprovação pendente para o Gestor**.
Não insere logs fictícios nem aprova respostas. No modo sem provedor, a recuperação determinística é identificada explicitamente.

## Documentação técnica

Toda a documentação exigida pelo enunciado está em [`docs/`](docs/README.md):

| Documento | Conteúdo |
| --- | --- |
| [Ficha de contexto e regras de negócio](docs/01-ficha-de-contexto.md) | Órgão, situação-problema, serviços MTP01–MTP05, regras, responsável humano e indicadores |
| [Arquitetura](docs/02-arquitetura.md) | Componentes, banco, fluxo, estados e segurança |
| [Agente TchapIA (PEAS)](docs/03-agente-tchapia.md) | Quadro PEAS, ferramentas, limites, falhas e auditoria |
| [Contrato de dados](docs/04-contrato-de-dados.md) | Dicionário de resposta, resposta pública e JSON Schema |
| [Acervo e indexação](docs/05-acervo-e-indexacao.md) | Origem, inventário e como indexar |
| [Matriz de testes](docs/06-matriz-de-testes.md) | Requisitos × testes, evidências e gabarito de demonstração |
| [Relatório técnico](docs/07-relatorio-tecnico.md) | Limitações, custos, riscos, robô de bancos e painel atuarial |
| [Mapeamento de serviços MTP01–MTP05](docs/08-mapeamento-servicos-mtp01-mtp05.md) | Escopo dos cinco serviços de demonstração e rastreabilidade |
| [Integração n8n](docs/09-integracao-n8n.md) | Automações por webhook e cron, eventos, endpoints e segurança |
| [Matriz de conformidade](docs/10-matriz-conformidade.md) | Requisitos RF01–RF12 × evidências no código e nos testes |
| [Exemplos reais](docs/exemplos/README.md) | Dicionário, minutas, decisões, respostas, dashboard e logs |

## Estrutura

```text
backend/              # API FastAPI, agente TchapIA, RAG, serviços e integrações
frontend/             # portal React com dois perfis: Cidadão e Gestor (painel)
n8n/workflows/ai/     # 13 workflows MTPREV.AI importados automaticamente pelo Docker
scripts/
  crawl_mtprev.py     # percorre o portal, salva as páginas e baixa os anexos
  extrair_texto.py    # converte PDFs/DOCX/XLSX em texto para o agente (RAG)
  classificar_documentos.py  # agrupa os documentos por tema/tipo -> dados/classificacao_documentos.xlsx
documentos_mtp/       # manifesto.csv — mapeamento (serviço, tema, caminho original) do conjunto curado
                      # (os PDFs foram removidos do versionamento; ver nota LGPD abaixo)
dados/
  indice.jsonl        # índice da coleta: cada página/documento com URL, página de origem e arquivo local
  paginas/ texto/     # subconjunto CURADO que o importador usa (o dump bruto foi removido; ver nota LGPD)
  classificacao_documentos.(csv|xlsx)  # grupos, subgrupos e inventário usados para curar o acervo
```

> **O RAG usa a pasta `dados/` pelo perfil curado** ([`backend/scripts/importar_acervo.py`](backend/scripts/importar_acervo.py),
> `ACERVO_DIR=../dados`), e não `documentos_mtp/` (esta guardava os PDFs já classificados, usados só como etapa
> intermediária da curadoria).
>
> **Nota LGPD (dez/2026).** O dump bruto da coleta e os PDFs originais continham CPFs de pessoas reais. Como não
> são lidos pela importação, foram **removidos do versionamento**, mantendo `dados/indice.jsonl`, os
> `classificacao_documentos.*`, o `documentos_mtp/manifesto.csv` e o subconjunto curado que o importador usa
> (três normativos tiveram CPFs mascarados). A coleta completa é reproduzível com os `scripts/`. O histórico Git
> **não** foi reescrito. Detalhes em [Acervo e indexação](docs/05-acervo-e-indexacao.md) e
> [Auditoria de segurança e LGPD](docs/14-auditoria-seguranca-lgpd.md).

## Resultado da coleta (dezembro de 2026)

Números **originais** da coleta (histórico da metodologia; o material bruto não é versionado):

| Item | Quantidade | Observação |
| --- | --- | --- |
| Páginas do portal | **4.272** | reproduzível com `scripts/crawl_mtprev.py` |
| Documentos coletados do portal | **3.861** (3,6 GB) | fora do repositório |
| Textos extraídos | **3.472** | dump bruto removido do versionamento (LGPD) |
| Documentos sem texto (escaneados / imagem) | **334** | precisam de OCR |
| Documentos com erro de leitura | **55** | PDFs protegidos por senha (extratos bancários de investimentos) |
| **Acervo curado efetivamente indexado** | **138 documentos / 1.410 trechos** | `dados/` (perfil curado) → [inventário](docs/inventario_acervo.csv) |

Tipos de documento: majoritariamente PDF, além de XLSX, DOCX e DOC. Do acervo bruto foi
selecionado e classificado o conjunto curado que alimenta o assistente (ver inventário).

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
| n8n (automações) | <http://localhost:5678> — ver [docs/09](docs/09-integracao-n8n.md) |

Na primeira subida a API aplica as migrações e cria os usuários de demonstração e o
acervo (`scripts/seed.py`). Para parar: `docker compose down`.

> Para rodar sem n8n, use `AI_WORKFLOWS_N8N=false` e `N8N_HABILITADO=false`. Para demonstrar o Agent n8n,
> configure `AI_WORKFLOWS_N8N=true`, `AI_N8N_USE_MODEL=true` e o provedor, conforme [docs/11](docs/11-mtprev-ai-command-center.md).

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
| Cidadão (Diego Exemplo) | `diego@demo.mtprev.example` | `Demo@MTPrev2026` |
| Gestor (painel) | `gestor@demo.mtprev.example` | `Demo@MTPrev2026` |

O sistema acadêmico usa **apenas esses dois perfis**, com um perfil por conta:

- **Cidadão:** cadastra-se, envia solicitações e documentos, complementa informações e acompanha seus próprios pedidos e respostas.
- **Gestor (painel):** opera todo o painel; analisa, corrige, reprocessa, aprova ou reprova solicitações e relatórios; gerencia usuários, acervo, parâmetros, indicadores e auditoria.

Podem ser cadastrados vários cidadãos pelo cadastro público ou por **Painel → Usuários → Novo usuário**.
O cadastro público sempre cria um Cidadão. O gestor também pode cadastrar outros gestores pelo painel.
Um mesmo gestor pode editar e aprovar, em ações separadas; cada edição exige nova aprovação da versão atual.

**Banco existente:** `alembic upgrade head` aplica a migração `0004`, consolidando Analista, Revisor e
Administrador em Gestor, sem apagar usuários, solicitações ou auditoria. Os cidadãos mantêm o perfil.
Contas legadas continuam disponíveis; uma instalação nova cria somente Diego e Gestor como exemplos.

> Essas contas são só para demonstração. Em produção, troque `SEED_SENHA_DEMO` ou desative os usuários de demonstração.

### Inteligência artificial

A entrega usa a OpenAI, com RAG híbrido (busca semântica por embeddings + busca textual) e
geração natural fundamentada apenas no acervo. Configuração de referência no `.env`:

- `LLM_PROVEDOR=openai` e `LLM_MODELO=gpt-4.1`
- `EMBEDDINGS_PROVEDOR=openai` e `EMBEDDINGS_MODELO=text-embedding-3-small` (768 dimensões)
- `OPENAI_API_KEY=...` (sua chave)

Alternativas suportadas, sem chave externa:

- **Ollama local:** `LLM_PROVEDOR=ollama`, `LLM_MODELO=qwen2.5:7b`, `ollama pull qwen2.5:7b`;
  embeddings com `EMBEDDINGS_PROVEDOR=ollama` e `nomic-embed-text`.
- **Modo extrativo (sem LLM):** `LLM_PROVEDOR=nenhum` e `EMBEDDINGS_PROVEDOR=hash` — o TchapIA
  responde recortando trechos do acervo, sem redação por modelo externo.

Ao trocar o provedor ou o modelo de embeddings, **reindexe o acervo** (pelo painel do
gestor ou pelo endpoint de reindexação da API) — ver [docs/05](docs/05-acervo-e-indexacao.md).

> **Segurança:** nunca versione a `OPENAI_API_KEY`. Ela fica só no `.env` (ignorado pelo
> Git). Se uma chave for exposta, revogue-a no painel da OpenAI e gere outra.

### Testes

Os testes do backend usam um PostgreSQL real: suba antes o banco (passo 1 da opção 2).

```bash
cd backend && ../.venv/Scripts/python -m pytest              # suíte completa; evidências em docs/evidencias/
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
| Agentes de IA | **Agno** (framework de agentes), orquestrador **MTPREV.AI** e assistente **TchapIA** (`backend/app/agents/`) |
| Modelos de linguagem (LLM) | **OpenAI `gpt-4.1`** (padrão da entrega); **Ollama** local (`qwen2.5:7b`) ou modo extrativo como alternativa |
| RAG | chunking, recuperação **híbrida** (semântica + textual, com RRF) e geração natural com evidências (`backend/app/rag/`) |
| Embeddings e banco vetorial | OpenAI `text-embedding-3-small` (768d), Ollama `nomic-embed-text` ou hash local; **PostgreSQL + pgvector** |
| Automação (workflows) | **n8n 3.5.6** — AI Agent, cinco tools e 13 workflows (`n8n/workflows/ai/`) |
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
