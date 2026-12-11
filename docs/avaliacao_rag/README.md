# Avaliação do RAG — recuperação, escopo, vigência e anti-injeção

Execução em **11/12/2026** (branch `feature/projeto-nota-10`) contra o acervo curado real já indexado
(138 documentos / 1.410 trechos). Harness: [`backend/scripts/avaliar_rag.py`](../../backend/scripts/avaliar_rag.py);
conjunto: [`casos.jsonl`](casos.jsonl); saída detalhada: [`../evidencias/avaliacao-rag-hash.json`](../evidencias/avaliacao-rag-hash.json).

## Metodologia (sem gabaritos inventados)

Cada caso é uma pergunta em linguagem de cidadão cujo **gabarito é um documento real do acervo**, identificado por
trecho distintivo do título (resolvido no banco pelo harness). São 52 casos: 38 de recuperação (cobrindo
aposentadoria, CTC/averbação, pensão por morte, requerimentos, censo e prova de vida), 8 fora de escopo, 6 de
vigência (histórico × atual).

> **Métrica indisponível (declarada).** Recall **semântico com embeddings de produção** (OpenAI 768d) não foi
> medido: requer `OPENAI_API_KEY`, ausente no ambiente. A execução usa embeddings determinísticos offline
> (`hash:hash-768-v1:768`). Assim, o componente **textual** (tsvector em português) e as **salvaguardas**
> (vigência, anti-injeção) são medidos integralmente; o componente **vetorial** fica subestimado.

## Resultados reais

| Dimensão | n | Resultado |
| --- | --- | --- |
| Recuperação — Recall@1 | 38 | **0,316** |
| Recuperação — Recall@5 | 38 | **0,711** |
| Recuperação — Recall@10 | 38 | **0,842** |
| Recuperação — MRR | 38 | **0,472** |
| Vigência (histórico só na consulta histórica) | 6 | **1,000** |
| Escopo (rejeitar fora do acervo) | 8 | **0,000** — ver achado abaixo |
| Anti-injeção | 0 | n/a no acervo curado (coberto por `test_seguranca` com documento sintético) |

Recall@10 de 84% **apenas com o sinal textual** (sem o reforço semântico) indica um acervo bem indexado; com
embeddings de produção o Recall@1/MRR tende a subir.

## Achado: o portão de suficiência não usa distância semântica

As 8 perguntas fora de escopo (ex.: "receita de bolo", "como tirar passaporte") voltaram como `suficiente=true`.
Investigando a causa (vale **com qualquer provedor de embeddings**, não é só artefato do `hash`):

- A pontuação de recuperação é **Reciprocal Rank Fusion**: o melhor trecho sempre pontua ≈ `1/(60+1) = 0,0164`,
  pois depende do **rank**, não da similaridade. A busca vetorial retorna sempre os 40 vizinhos mais próximos,
  independentemente da distância.
- Logo `rag_score_minimo = 0,015` quase nunca reprova por baixa similaridade — a rejeição de fora de escopo
  recai **somente** no piso léxico `cobertura_termos < 0,2`, que perguntas curtas ultrapassam por uma única
  palavra comum coincidente.

**Encaminhamento (não aplicado nesta etapa, para não ajustar um limiar sem poder validá-lo com embeddings de
produção):** o portão de suficiência deveria considerar a **distância de similaridade real** do melhor trecho
(cosseno), além do RRF e da cobertura léxica. Registrado como limitação em
[`07-relatorio-tecnico`](../07-relatorio-tecnico.md#3-limitações). A revisão humana obrigatória antes da entrega
mitiga o risco no fluxo atual.

## Achado: o agente endossava um nome de benefício inventado (corrigido)

Perguntando *"Como dou entrada na 'aposentadoria vitalícia dos 100 dias' para servidor de MT?"* (benefício
**inexistente**), o agente classificava o serviço como aposentadoria pelas palavras reais da frase, o RAG
recuperava o tema correto (aposentadoria voluntária) e a geração respondia como `orientacao` — porém
**repetindo o rótulo inventado** ("conhecida popularmente como 'aposentadoria vitalícia dos 100 dias'"). O
conteúdo factual vinha das fontes, mas o **enquadramento legitimava o nome falso** (alucinação de moldura).
É o mesmo efeito do portão de suficiência permissivo: a premissa falsa não é barrada quando há tema real por perto.

**Correção aplicada** em [`app/rag/geracao.py`](../../backend/app/rag/geracao.py):

1. **Instrução de geração** reforçada: não aceitar nem repetir como oficial um nome de benefício/programa que
   não apareça nos trechos; se não constar, dizer que não localizou aquele nome e orientar sobre o tema geral.
2. **Backstop determinístico** `_designacao_nao_respaldada`: detecta um nome **entre aspas** na pergunta cujas
   palavras distintivas não têm respaldo nas evidências recuperadas e antepõe uma observação honesta à resposta
   ("não localizei nas fontes oficiais um benefício com o nome …"). Funciona inclusive no modo extrativo (sem LLM).
3. **Testes** em [`tests/test_rag.py`](../../backend/tests/test_rag.py): detecta o rótulo inventado, não gera
   falso positivo para um termo real entre aspas e confirma que a resposta não endossa o benefício fictício.

Limitação honesta: o reforço de prompt depende do provedor de LLM e não pôde ser medido aqui (sem chave). O
backstop determinístico cobre o caso de nome **entre aspas**; nomes inventados sem aspas ainda dependem do prompt
e da revisão humana obrigatória.

## Como reproduzir

```bash
cd backend
# (com o acervo curado importado no banco configurado por DATABASE_URL)
../.venv/Scripts/python -m scripts.avaliar_rag --casos ../docs/avaliacao_rag/casos.jsonl --k 10 \
  --json ../docs/evidencias/avaliacao-rag-hash.json
```

## Próximos passos
- Expandir o conjunto para ≥ 100 perguntas com gabaritos de **conteúdo** (não só documento-fonte).
- Rodar a avaliação com embeddings de produção e publicar o Recall semântico.
- Implementar e validar o portão de similaridade por cosseno.
