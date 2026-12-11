# 14. Auditoria de segurança e LGPD

Registro factual da auditoria executada em **11/12/2026** na branch `feature/projeto-nota-10`. Contém apenas
achados e evidências efetivamente produzidos; nada é estimado ou fabricado.

## 1. Segredos e credenciais

**Método.** Varredura dos arquivos versionados e de **todo o histórico Git** por chaves de API, tokens e
credenciais (`git log --all -p -S 'sk-'`, mais busca por padrões `api_key|secret|password|token|bearer` com
valor literal).

**Resultado.** ✅ Nenhum segredo encontrado. As únicas ocorrências são:
- `backend/app/integracoes/n8n.py`: `HEADER_SECRET = "X-MTPrev-Secret"` — **nome** de cabeçalho, não um valor.
- `backend/tests/test_inteligencia.py`: asserção `"sk-proj-" not in ...` — teste que **garante a ausência** de chave.

`.env` e `.env.*` estão no `.gitignore` (apenas `.env.example`, com placeholders, é versionado).

## 2. Dados pessoais (LGPD)

**Achado.** O dump bruto da coleta (`dados/texto/`, `dados/paginas/`) e os PDFs originais classificados
(`documentos_mtp/`) continham **CPFs de pessoas reais** — 133 arquivos de texto com 882 CPFs únicos, mais PDFs
(o próprio `.dockerignore` já registrava que `documentos_mtp/` “contém dados pessoais reais — nunca deve entrar”).
Esse material **não é lido** pela importação do RAG, que usa apenas o perfil curado de `dados/`.

**Ação (decisão do responsável: enxugar o dump bruto, sem reescrever o histórico).**

| Alvo | Ação | Qtde |
| --- | --- | --- |
| Dump bruto fora do perfil curado (`dados/texto`, `dados/paginas`) | Removido do versionamento | 7.577 arquivos |
| Editais que são listas nominais em massa (curados, bloqueados pelo pipeline) | Removidos | 2 arquivos |
| Normativos curados com poucos CPFs (Portaria 080/2020, IN Conjunta CTC, Edital Convocação) | **CPFs mascarados** in loco | 3 arquivos |
| PDFs originais `documentos_mtp/` (120 MB) | Removidos (preservado só `manifesto.csv`, sem PII) | 344 arquivos |
| `dados/indice.jsonl`, `classificacao_documentos.(csv\|xlsx)`, `manifesto.csv` | Preservados (verificados sem CPF) | — |

**Verificação.** Varredura final em **todos** os arquivos versionados (validando dígitos de CPF e listas nominais,
excluídas as fixtures de teste): **0 arquivos com CPF real**. O repositório caiu de ~8.000 para **418 arquivos**
rastreados.

**Reprodutibilidade do RAG após a limpeza.** Importação curada em banco limpo (`importar_acervo --perfil curado`,
embeddings `hash`):

```json
{ "perfil": "curado", "selecionados": 144, "documentos": 138, "indexados": 138,
  "bloqueados_dados_pessoais": 0, "falhas": 0, "total_chunks": 1410, "duracao_s": 6.7 }
```

O pipeline de bloqueio de PII continua ativo e testado (`test_seguranca`, fixture sintética do acervo com
documento `T-CPF`); o contador de bloqueios é **0** apenas porque a fonte já está higienizada.

**Limitação registrada.** O histórico Git **não** foi reescrito (instrução explícita). Os CPFs permanecem em
commits anteriores; uma reescrita (`git filter-repo`) exigiria autorização e coordenação com o remoto.

## 3. Controles de segurança exercitados pela suíte

Os testes abaixo passam na suíte real (310 testes backend, PostgreSQL+pgvector reais):

| Controle | Onde | Teste |
| --- | --- | --- |
| Hash de senha Argon2id, JWT curto + refresh, limite de tentativas | `services/autenticacao.py`, `security/` | `test_seguranca`, `test_api` |
| Isolamento entre cidadãos (sem acesso cruzado) | `api/deps.py`, repositórios | `test_perfis`, `test_api` |
| RBAC Cidadão × Gestor | `api/v1/gestao.py`, `api/deps.py` | `test_admin`, `test_perfis` |
| Anti prompt injection (acervo e chat) | `rag/indexador.py`, `agents/previa_chat.py` | `test_seguranca`, `test_guardrails_llm` |
| Mascaramento de PII em logs e para provedores externos | `security/pii.py` | `test_seguranca` |
| Aprovação humana obrigatória antes da entrega | `services/revisao_individual.py`, `relatorios.py` | `test_dominio`, `test_api` |
| Rate limiting (fallback em memória quando o Redis falha) e proteção do webhook de callback n8n (segredo obrigatório) | `security/ratelimit.py`, `integracoes/n8n.py`, `api/v1/outros.py` | `test_integracoes_n8n_llm`, `test_resiliencia` |

A cobertura dos módulos exercitados ficou em `security/ratelimit.py` 96% e `integracoes/n8n.py` 100% na execução registrada em
[`evidencias/testes-mtprev-ai-backend.txt`](evidencias/testes-mtprev-ai-backend.txt).

## 4. Itens em aberto (próximas etapas da auditoria)

- Avaliação quantitativa do RAG: etapa inicial concluída (52 casos, Recall@10=0,84 textual, vigência 100%) em
  [`avaliacao_rag/README.md`](avaliacao_rag/README.md); expandir para ≥100 e rodar com embeddings de produção.
- Teste de prompt injection indireta ponta a ponta (documento malicioso → recuperação → geração).
