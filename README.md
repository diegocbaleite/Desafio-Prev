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

## Como reproduzir

```bash
pip install -r requirements.txt
python scripts/crawl_mtprev.py      # coleta (retomável)
python scripts/extrair_texto.py     # extração de texto
```

## Fonte dos dados

Dados públicos coletados do portal oficial do MTPREV em dezembro de 2026.
Nenhum dado pessoal ou de área restrita (Portal do Segurado) foi coletado.
