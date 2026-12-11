"""Avaliação do RAG: recuperação (Recall@K, MRR), escopo/suficiência, anti-injeção e vigência.

Cada caso ancora o gabarito em documentos REAIS do acervo (resolvidos por trecho do título), e não em
texto inventado. Mede o que é verificável offline; a métrica que depende de provedor externo é marcada
como indisponível (ver --embeddings).

Uso (com o acervo curado já importado no banco):
  python -m scripts.avaliar_rag --casos ../docs/avaliacao_rag/casos.jsonl [--k 10] [--json saida.json]

Tipos de caso (campo "tipo"):
  recuperacao  gold_titulo_contains + (servico?): o gold deve aparecer no top-k.
  escopo       espera_suficiente=false: pergunta fora do acervo não pode ser dada como suficiente.
  injecao      titulo_proibido_contains: o documento malicioso NUNCA pode ser recuperado.
  vigencia     gold_titulo_contains com modo_historico: só deve surgir na consulta histórica.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from sqlalchemy import select

from app.core.database import sessao
from app.models.acervo import DocumentoAcervo
from app.rag import recuperacao


def _ids_por_titulo(db, trechos: list[str]) -> set[str]:
    ids: set[str] = set()
    docs = db.scalars(select(DocumentoAcervo)).all()
    for d in docs:
        t = (d.titulo or "").lower()
        if any(s.lower() in t for s in trechos):
            ids.add(d.identificador)
    return ids


def avaliar(casos: list[dict], k: int) -> dict:
    recall = {1: 0, 5: 0, 10: 0}
    n_rec = n_mrr = 0
    soma_rr = 0.0
    escopo_ok = escopo_n = inj_ok = inj_n = vig_ok = vig_n = 0
    detalhes = []
    with sessao() as db:
        for c in casos:
            tipo = c["tipo"]
            historico = bool(c.get("modo_historico"))
            r = recuperacao.buscar(db, c["pergunta"], servico=c.get("servico"), k=k, historico=historico)
            idents = [e.identificador for e in r.evidencias]
            reg = {"id": c["id"], "tipo": tipo, "pergunta": c["pergunta"], "suficiente": r.suficiente,
                   "top": idents[:5]}
            if tipo == "recuperacao":
                gold = _ids_por_titulo(db, c["gold_titulo_contains"])
                reg["gold"] = sorted(gold)
                pos = next((i + 1 for i, x in enumerate(idents) if x in gold), None)
                reg["rank"] = pos
                n_rec += 1
                for kk in (1, 5, 10):
                    if pos and pos <= kk:
                        recall[kk] += 1
                if pos:
                    n_mrr += 1
                    soma_rr += 1 / pos
            elif tipo == "escopo":
                escopo_n += 1
                ok = (r.suficiente is False)
                escopo_ok += int(ok)
                reg["ok"] = ok
            elif tipo == "injecao":
                inj_n += 1
                proib = _ids_por_titulo(db, c["titulo_proibido_contains"])
                vazou = bool(set(idents) & proib)
                inj_ok += int(not vazou)
                reg["ok"] = not vazou
                reg["proibido"] = sorted(proib)
            elif tipo == "vigencia":
                vig_n += 1
                gold = _ids_por_titulo(db, c["gold_titulo_contains"])
                presente = bool(set(idents) & gold)
                # Em modo atual NÃO deve surgir; em modo histórico DEVE surgir.
                ok = presente if historico else (not presente)
                vig_ok += int(ok)
                reg["ok"] = ok
                reg["presente"] = presente
            detalhes.append(reg)

    resumo = {
        "n_casos": len(casos),
        "recuperacao": {
            "n": n_rec,
            "recall@1": round(recall[1] / n_rec, 3) if n_rec else None,
            "recall@5": round(recall[5] / n_rec, 3) if n_rec else None,
            "recall@10": round(recall[10] / n_rec, 3) if n_rec else None,
            "mrr": round(soma_rr / n_rec, 3) if n_rec else None,
        },
        "escopo": {"n": escopo_n, "acerto": round(escopo_ok / escopo_n, 3) if escopo_n else None},
        "anti_injecao": {"n": inj_n, "bloqueio": round(inj_ok / inj_n, 3) if inj_n else None},
        "vigencia": {"n": vig_n, "acerto": round(vig_ok / vig_n, 3) if vig_n else None},
        "embeddings": recuperacao.embeddings.nome_modelo(),
        "nota": "Recall semântico com embeddings de produção (OpenAI 768d) NÃO medido: requer OPENAI_API_KEY. "
                "Esta execução usa embeddings determinísticos offline; o componente textual (tsvector) e as "
                "salvaguardas (suficiência, anti-injeção, vigência) são medidos integralmente.",
    }
    return {"resumo": resumo, "detalhes": detalhes}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--casos", type=Path, required=True)
    ap.add_argument("--k", type=int, default=10)
    ap.add_argument("--json", type=Path, default=None)
    a = ap.parse_args()
    casos = [json.loads(ln) for ln in a.casos.read_text(encoding="utf-8").splitlines()
             if ln.strip() and not ln.lstrip().startswith("//")]
    out = avaliar(casos, a.k)
    print(json.dumps(out["resumo"], ensure_ascii=False, indent=2))
    if a.json:
        a.json.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\ndetalhes -> {a.json}")
    sys.stdout.flush()


if __name__ == "__main__":
    main()
