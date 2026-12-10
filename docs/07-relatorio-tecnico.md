# 7. Relatório técnico — limitações, custos e riscos

## 1. Síntese

O **MTPrev Digital** é um protótipo acadêmico, **não oficial**, que demonstra o fluxo completo pedido no enunciado:
recebe a solicitação com protocolo, processa arquivos em vários formatos, fundamenta a orientação no acervo real do
MTPrev (RAG), gera o dicionário de resposta e a minuta, submete tudo à revisão humana e entrega ao cidadão somente
a versão aprovada. No lado gerencial, calcula indicadores, gera a minuta do relatório e passa pela revisão. Um agente
coordena o processamento por meio de ferramentas com contrato, com auditoria completa.

| Indicador do projeto | Valor |
| --- | --- |
| Requisitos funcionais atendidos | RF01 a RF12 (ver a [matriz de testes](06-matriz-de-testes.md)) |
| Testes automatizados | 150 no backend (88% de cobertura) e 6 no frontend, todos aprovados |
| Acervo indexado | 140 documentos oficiais, 135 autorizados, 1.361 trechos |
| Serviços modelados | 10 (MTP01–MTP10) |
| Rotas da API | mais de 60 (OpenAPI em `/docs`) |

## 2. Decisões técnicas principais

| Decisão | Motivo |
| --- | --- |
| Plano do agente determinístico, com o LLM só dentro das ferramentas de geração | O enunciado exige que cálculos, permissões, transições e liberação sejam controlados pela aplicação. Também deixa o comportamento testável e auditável |
| Modo **extrativo** padrão, sem LLM | Roda sem chave de API, sem custo e de forma reprodutível. Nunca "inventa": só cita trechos literais |
| PostgreSQL + pgvector em vez de um banco vetorial separado | Um só banco para dados operacionais, acervo e auditoria. Os filtros de autorização e vigência ficam no mesmo SQL da busca |
| Busca híbrida (vetor + texto em português) com RRF | Os *embeddings* locais por hash são fracos semanticamente; a busca textual compensa e acerta termos exatos (CTC, averbação) |
| Aprovação vinculada a versão + hash | Impede aprovar um conteúdo diferente do que o revisor viu |
| Auditoria somente inserção, com cadeia de hashes | Torna detectável qualquer adulteração do histórico |

## 3. Limitações

**Do domínio e dos dados**

- Protótipo **não oficial**: não concede, nega nem revisa benefícios; não integra com SEAP, SISPREV ou Portal do Servidor; não verifica tempo de cargo nem averbações reais.
- A simulação (MTP02) cobre a regra geral, os pontos e o pedágio de 100% para servidores em geral e professores. Policiais, atividade especial e pessoa com deficiência **não** estão implementados, e o cálculo de proventos não é feito.
- O checklist completo de pensão por morte só existe no acervo para ex-cônjuge; para os demais vínculos foram usados os documentos comuns da página oficial.
- O serviço de prova de vida (MTP06) se baseia no Recadastramento 2026, já encerrado. Por isso é só orientativo.
- A **data de publicação** dos documentos não foi extraída automaticamente: o campo está vazio no [inventário](inventario_acervo.csv). Versão e ano aparecem no rótulo quando constam no nome do arquivo. A vigência foi classificada por regras de nome (ex.: versões antigas da Cartilha → `substituido`).
- 334 documentos do portal são imagens sem texto (OCR não aplicado em massa) e 55 são PDFs com senha. Ficaram fora do RAG.
- Os dados de solicitações são **fictícios**; os indicadores não representam a demanda real do MTPrev.

**Técnicas**

- *Embeddings* por hash (padrão) têm qualidade semântica limitada. Para produção, use `text-embedding-3-small` ou `nomic-embed-text` e reindexe.
- A classificação do serviço é feita por palavras-chave do catálogo. Textos ambíguos podem ser classificados errado; nesse caso vale o serviço escolhido pelo cidadão, e a divergência é registrada.
- O detector de *prompt injection* é baseado em padrões. Ataques novos podem passar, mas o dano fica limitado porque o modelo não tem ferramentas de decisão.
- Transcrição de áudio e OCR dependem de componentes opcionais (Whisper e Tesseract). Sem eles, o anexo gera pendência e o serviço continua funcionando.
- O limite de tentativas usa memória local quando o Redis está fora do ar; com vários processos da API, cada um conta separadamente.

## 4. Custos

**Modo padrão (extrativo, *embeddings* por hash, sem transcrição): custo de IA zero.** O único custo é a infraestrutura.

Estimativa com LLM pago, usando os preços de referência que estão no código (USD por 1 milhão de tokens; **confirme na
tabela oficial vigente do provedor**):

| Item | Premissa | Custo estimado |
| --- | --- | --- |
| Minuta individual (`gpt-4.1-mini`: US$ 0,40 entrada / US$ 1,60 saída) | 6 trechos × ~275 tokens + ~600 de instruções ≈ 2.300 tokens de entrada; ~400 de saída | ≈ US$ 0,0016 por solicitação |
| Resposta do chat com RAG | Mesma ordem de grandeza da minuta | ≈ US$ 0,0015 por pergunta |
| 1.000 solicitações + 5.000 perguntas por mês | — | ≈ US$ 9 por mês |
| Indexação do acervo (`text-embedding-3-small`, US$ 0,02 por 1M) | 1.361 trechos × ~275 tokens ≈ 375 mil tokens | ≈ US$ 0,01 por reindexação completa |
| Alternativa local (Ollama `qwen2.5:7b` + `nomic-embed-text`) | Sem custo por token | Custo de hardware (≈ 8 GB de RAM; GPU recomendada) |

O consumo real fica registrado por execução (`tokens_entrada`, `tokens_saida`, `custo_estimado_usd`) e aparece no
painel de monitoramento do agente.

## 5. Riscos e mitigações

| Risco | Prob. | Impacto | Mitigação implementada |
| --- | --- | --- | --- |
| Resposta errada chegar ao cidadão | Média | Alto | Revisão humana obrigatória imposta por código; versão + hash; outro revisor aprova edições |
| Alucinação do LLM (fatos ou números) | Média | Alto | Geração só a partir dos trechos recuperados; validação da saída; números do relatório conferidos com o snapshot; volta ao modo extrativo |
| Uso de norma revogada | Média | Alto | Filtro de vigência no SQL; documentos históricos só na consulta histórica, sinalizados |
| Vazamento de dados pessoais | Baixa | Alto | Documentos com CPF ou listas nominais fora do acervo; mascaramento em logs e no texto enviado ao LLM; isolamento por usuário; dados de teste fictícios |
| *Prompt injection* (chat ou documento) | Média | Médio | Detecção, delimitação do conteúdo não confiável, exclusão de trechos suspeitos e ausência de ferramentas de decisão |
| Acesso indevido | Baixa | Alto | JWT curto + *refresh* rotativo, RBAC de menor privilégio, segregação de funções, limite de tentativas |
| Falha do provedor ou do worker | Média | Médio | Novas tentativas com *backoff*, retomada automática, estado preservado, idempotência |
| Desatualização do acervo | Alta | Médio | Versionamento por hash, reimportação idempotente, desativação com motivo; recomenda-se revisão periódica |
| Viés da classificação por palavras-chave | Média | Baixo | Divergência registrada; serviço confirmado pelo cidadão; revisão humana |
| Usuário entender a resposta como decisão oficial | Média | Médio | Aviso fixo em toda resposta; o validador bloqueia frases de garantia ou concessão |

## 6. Próximos passos sugeridos

1. Integrar com os sistemas oficiais (consulta de vida funcional) mediante convênio e base legal.
2. Adotar *embeddings* semânticos e avaliar a recuperação com um conjunto de perguntas e gabarito.
3. Aplicar OCR em lote nos 334 documentos digitalizados e extrair as datas de publicação.
4. Implementar as regras de aposentadoria que faltam (policiais, especial, PcD) com validação de um atuário ou analista.
5. Fazer testes de usabilidade e acessibilidade (WCAG) com usuários reais.

## 7. Funcionalidades complementares

Desenvolvidas além dos requisitos mínimos, para o painel de gestão. Não substituem os 5 gráficos e 5 tabelas do RF07.

### 7.1 Painel de gestão atuarial

- **O que é:** página [`gestao-atuarial.tsx`](../frontend/src/pages/gestao-atuarial.tsx) com o déficit técnico atuarial por plano (Financeiro, Militares/SPSM, Previdenciário) e sua evolução por Avaliação Atuarial.
- **Fonte:** documentos públicos da página "Gestão Atuarial" do portal MTPrev (Relatório de Gestão Atuarial 2026, Avaliação Atuarial 2026 – Militares, "Atuária em Números" e Resultados da Avaliação Atuarial 2026), com links na própria página.
- **Limitação:** os valores foram **transcritos dos documentos** e ficam fixos no código. Não são calculados a partir do banco e precisam ser atualizados a cada nova Avaliação Atuarial. É um painel **informativo**.

### 7.2 Robô de solidez bancária

- **O que é:** serviço [`robo_bancos.py`](../backend/app/services/robo_bancos.py) e página [`robo-bancos.tsx`](../frontend/src/pages/robo-bancos.tsx) que ranqueiam bancos como **contraparte** de aplicações do RPPS. Os critérios são capital (Basileia 25%, Capital Principal 20%), alavancagem (15%), rentabilidade (ROE 15%), imobilização (5%) e porte (20%), com alertas prudenciais (Basileia abaixo de 10,5%, alavancagem abaixo de 3%, imobilização acima de 50%).
- **Fonte:** APIs públicas do Banco Central, sem autenticação: IF.data (conglomerados prudenciais, data-base trimestral mais recente) e SGS (Selic e IPCA em 12 meses, como contexto).
- **Operação:** roda uma vez por dia (06:30, Celery beat) e sob demanda no painel. Cada chamada tem tempo limite, e a execução inteira tem prazo de 5 minutos. Se o Banco Central estiver indisponível, o painel usa a cópia salva [`ranking_bancos_inicial.json`](../backend/app/services/dados/ranking_bancos_inicial.json).
- **Limitações:** é **apoio à decisão** do Comitê de Investimentos. Mede solidez, não a taxa oferecida (o BCB não publica taxas de CDB/LF por banco). Não substitui o credenciamento, a Política de Investimentos nem a verificação de enquadramento na Resolução CMN nº 4.963/2021. Cooperativas ficam fora do ranking.
- **Testes:** 4 testes independentes ([`test_robo_bancos.py`](../backend/tests/test_robo_bancos.py)).
