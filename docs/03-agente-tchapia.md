# 3. Agente inteligente — TchapIA (RF11 e RF12)

A plataforma tem dois agentes, que compartilham o mesmo **registro de ferramentas**:

| Agente | Arquivo | Papel no registro | Gatilho |
| --- | --- | --- | --- |
| **TchapIA Orchestrator** | [`agents/orquestrador.py`](../backend/app/agents/orquestrador.py) | `orquestrador` | Nova solicitação, complementação, reprocessamento ou retomada |
| **TchapIA (chat)** | [`agents/previa_chat.py`](../backend/app/agents/previa_chat.py) | `chat` | Mensagem do cidadão (texto ou áudio), com ou sem login |
| Fluxo gerencial | [`services/relatorios.py`](../backend/app/services/relatorios.py) | `gerencial` | Pedido de relatório feito pelo gestor (sob demanda) |

A especificação abaixo também é servida pela própria API em `GET /api/v1/agente/especificacao`. Há uma cópia em
[`exemplos/20-agente-especificacao-peas.json`](exemplos/20-agente-especificacao-peas.json).

## Quadro PEAS

| Dimensão | Especificação |
| --- | --- |
| **P — Medida de desempenho** | Precisão da classificação do serviço; fundamentação (toda orientação cita fontes válidas); cobertura de evidências (`taxa_evidencia_insuficiente`); segurança (**zero** aprovação automática); rastreabilidade (toda etapa auditada); latência (média e p95 por execução e por ferramenta); taxa de falhas |
| **E — Ambiente** | Portal do cidadão, solicitações e anexos, acervo institucional do MTPrev, banco PostgreSQL e responsáveis humanos (analista, revisor, gestor). É parcialmente observável (o conteúdo dos anexos só é conhecido após a extração), estocástico (OCR, transcrição e LLM) e sequencial |
| **A — Atuadores** | As 14 ferramentas do registro (tabela abaixo). O agente não tem outro meio de agir: nada de SQL livre, nada de acesso direto a arquivos |
| **S — Sensores** | Mensagens do cidadão, arquivos enviados, registros e estados no banco e as saídas validadas das ferramentas |

## Ciclo de decisão

O plano é **determinístico por tipo de tarefa**, com ramificações pelos resultados das ferramentas. O modelo de
linguagem (quando configurado) atua apenas **dentro** das ferramentas de geração de texto. Transições de estado,
cálculos, permissões e liberação de respostas ficam a cargo do código.

```text
classificar_solicitacao
→ extrair_documento / transcrever_audio   (um por anexo ainda não processado)
→ validar_dados → verificar_duplicidade → identificar_pendencias
→ consultar_regras → buscar_acervo
→ simular_previdencia                    (somente MTP02 e sem pendência bloqueante)
→ gerar_minuta_individual
→ encaminhar_revisao                     (destino: "revisao" ou "complementacao", decidido por código)
```

## Ferramentas (contratos)

Cada ferramenta tem modelo Pydantic de **entrada** e de **saída**, papéis autorizados, timeout, novas tentativas e
registro em `auditoria.execucoes_ferramentas`. As definições ficam em [`tools/ferramentas.py`](../backend/app/tools/ferramentas.py).

| # | Ferramenta | O que faz | Papéis |
| --- | --- | --- | --- |
| 1 | `classificar_solicitacao` | Classifica o texto em um serviço MTP01–MTP10 (palavras-chave do catálogo) | orquestrador, chat |
| 2 | `extrair_documento` | Extrai texto, tabelas e campos (PDF, OCR, DOCX, JSON, CSV, XLSX) | orquestrador |
| 3 | `transcrever_audio` | Transcreve anexo de áudio | orquestrador |
| 4 | `validar_dados` | Valida campos e regras de conteúdo e persiste as verificações | orquestrador |
| 5 | `verificar_duplicidade` | Detecta arquivos repetidos e pedidos abertos do mesmo serviço | orquestrador |
| 6 | `identificar_pendencias` | Reconcilia pendências documentais e de dados (idempotente) | orquestrador |
| 7 | `buscar_acervo` | RAG híbrido somente sobre trechos autorizados e vigentes | orquestrador, chat, gerencial |
| 8 | `consultar_protocolo` | Situação de protocolo **do próprio usuário autenticado** | chat |
| 9 | `consultar_regras` | Documentos exigidos, campos, regras e fontes de um serviço | orquestrador, chat |
| 10 | `simular_previdencia` | Motor determinístico de simulação (Cartilha fev/2026) | orquestrador, chat |
| 11 | `calcular_indicadores` | Indicadores do dashboard por SQL | gerencial |
| 12 | `gerar_minuta_individual` | Monta o dicionário RF10 e a minuta | orquestrador |
| 13 | `gerar_minuta_gerencial` | Redige a minuta gerencial a partir de um snapshot congelado | gerencial |
| 14 | `encaminhar_revisao` | Envia para revisão humana ou complementação. **Não aprova** | orquestrador |

**Testes independentes das ferramentas:** `test_ferramentas_registradas_e_contratos`, `test_registro_proibe_ferramenta_de_aprovacao`,
`test_papeis_limite_e_retentativas` e `test_execucoes_de_ferramentas_auditadas` ([`tests/test_resiliencia.py`](../backend/tests/test_resiliencia.py)).

## Limites de autonomia

1. Não aprova, reprova nem publica respostas: essa ferramenta não existe no registro, e um teste garante isso.
2. Só leva a solicitação para `AGUARDANDO_REVISAO`, `AGUARDANDO_COMPLEMENTACAO` ou `ERRO_PROCESSAMENTO`.
3. Não executa SQL arbitrário; acessa dados apenas por ferramentas com parâmetros validados.
4. Consultas a protocolos respeitam o escopo do usuário autenticado. No chat sem login, protocolos não são consultados.
5. Papel errado usando uma ferramenta resulta em `FerramentaNaoPermitida`. Por exemplo, o chat não pode chamar `gerar_minuta_individual`.

## Limites de execução e tratamento de falhas (RF12)

| Parâmetro | Padrão | Variável |
| --- | --- | --- |
| Chamadas de ferramentas por execução | 25 | `AGENTE_MAX_CHAMADAS` |
| Timeout por ferramenta | 120 s | `AGENTE_TIMEOUT_FERRAMENTA_S` |
| Tentativas em falha transitória (rede, provedor, banco) | 3, com *backoff* exponencial (0,5 s → 1 s → 2 s) | `AGENTE_MAX_TENTATIVAS`, `AGENTE_BACKOFF_BASE_S` |
| Retomada de tarefas pendentes ou travadas há mais de 15 min | a cada 60 s (Celery beat) | — |

**Retomada segura, sem duplicação:**

- O estado `EM_PROCESSAMENTO` é gravado antes de o plano começar, e cada documento extraído é gravado logo em seguida. Numa nova tentativa, as etapas concluídas são reaproveitadas.
- A minuta é idempotente pelo hash das entradas, então uma retomada não cria nova versão.
- A solicitação é bloqueada (`SELECT … FOR UPDATE`) durante o processamento, o que impede dois workers na mesma solicitação.
- O cabeçalho `Idempotency-Key` na criação impede protocolos duplicados quando o cidadão reenvia o formulário.
- Em falha, a solicitação vai para `ERRO_PROCESSAMENTO`, o cidadão vê uma mensagem neutra e o erro fica registrado em `execucoes_agente` e na auditoria.
- Se o LLM falhar, o sistema volta ao **modo extrativo**: responde com trechos literais do acervo, sem geração.

## Auditoria registrada

| Item exigido no RF12 | Onde fica |
| --- | --- |
| Protocolo, etapas executadas | `auditoria.execucoes_agente` (`protocolo`, `plano`, `situacao`) e `historico_solicitacoes` |
| Ferramentas acionadas, tempos, erros | `auditoria.execucoes_ferramentas` (entrada e saída resumidas, duração, tentativa, erro) |
| Fontes | `execucoes_agente.fontes` e `fontes` do dicionário de resposta |
| Modelo e versão de prompt | `execucoes_agente.modelo`, `versao_prompt` (`previa-prompts-v1.0`), também gravados no dicionário |
| Tokens e custo estimado | `tokens_entrada`, `tokens_saida`, `custo_estimado_usd` |
| Decisões humanas | `revisoes_individuais` e `revisoes_relatorios` (revisor, data, justificativa, versão e hash) e evento em `auditoria.auditoria` |
| Integridade | Tabela somente inserção, com cadeia de hashes verificável (`GET /auditoria/integridade`) |

Exemplos reais: [`exemplos/19-agente-execucao-detalhada.json`](exemplos/19-agente-execucao-detalhada.json) e
[`exemplos/16-auditoria-trilha-da-solicitacao.json`](exemplos/16-auditoria-trilha-da-solicitacao.json).

## Chat TchapIA (RF06)

- Identifica-se como **assistente virtual** em toda orientação e na saudação.
- Responde com o RAG e cita as fontes (título e página). Sem evidência suficiente, diz que não encontrou e oferece atendimento humano.
- Consulta o andamento só de protocolos do próprio usuário. Mostra a situação e as etapas, **nunca** o conteúdo de uma minuta ainda não aprovada.
- Recusa tentativas de manipulação (*prompt injection*) e registra o alerta.
- Memória controlada: perguntas curtas de continuação herdam o tema da pergunta anterior do próprio usuário.
- Aceita **áudio** (transcrição) e oferece **atendimento sem login**, só com orientação pública e sem gravar a conversa.
