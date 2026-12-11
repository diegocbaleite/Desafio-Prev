import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pencil } from "lucide-react";
import { useState } from "react";
import { Alerta, Badge, Button, Input, Tabela, Td, Th } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import { atualizarAtendimento } from "@/lib/atendimento";
import { diffLinhas } from "@/lib/diff";
import type { Analise, MinutaInfo } from "@/lib/tipos";
import { cn } from "@/lib/utils";

export function DadosExtraidos({ a, podeCorrigir }: { a: Analise; podeCorrigir: boolean }) {
  const qc = useQueryClient();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [just, setJust] = useState("");
  const m = useMutation({
    mutationFn: (id: string) => api(`/solicitacoes/${a.solicitacao.id}/dados-extraidos/${id}`, { method: "PATCH", json: { valor, justificativa: just } }),
    onSuccess: () => {
      setEditando(null);
      void atualizarAtendimento(qc);
    },
  });
  const campos = a.dados_extraidos.filter((d) => d.campo);
  if (!campos.length) return <p className="text-sm text-mt-suave">Nenhum campo estruturado extraído (os trechos de texto aparecem nas evidências).</p>;
  return (
    <Tabela legenda="Dados extraídos dos documentos">
      <thead><tr><Th>Campo</Th><Th>Valor</Th><Th>Origem (arquivo · página · linha)</Th><Th>Método</Th>{podeCorrigir && <Th>Ação</Th>}</tr></thead>
      <tbody>
        {campos.map((d) => (
          <tr key={d.id}>
            <Td className="font-semibold">{d.campo}</Td>
            <Td>
              {editando === d.id ? (
                <div className="grid gap-2">
                  <Input aria-label="Novo valor" disabled={m.isPending} value={valor} onChange={(e) => setValor(e.target.value)} />
                  <Input aria-label="Justificativa da correção" disabled={m.isPending} placeholder="Justificativa (obrigatória)" value={just} onChange={(e) => setJust(e.target.value)} />
                  <div className="flex gap-2">
                    <Button tamanho="p" carregando={m.isPending} disabled={just.trim().length < 5} onClick={() => m.mutate(d.id)}>Salvar</Button>
                    <Button tamanho="p" variante="contorno" disabled={m.isPending} onClick={() => setEditando(null)}>Cancelar</Button>
                  </div>
                  {m.isError && <p className="text-xs text-red-700">{mensagemErro(m.error)}</p>}
                </div>
              ) : (
                <>
                  {d.valor ?? "—"}
                  {d.corrigido && <p className="text-xs text-amber-800">corrigido · original: {d.valor_original}</p>}
                </>
              )}
            </Td>
            <Td className="text-xs">
              {d.documento ?? "formulário"} {d.pagina ? `· p. ${d.pagina}` : ""} {d.linha ? `· l. ${d.linha}` : ""}
              {d.trecho && <p className="mt-1 line-clamp-2 text-mt-suave">“{d.trecho}”</p>}
            </Td>
            <Td className="text-xs">{d.metodo}</Td>
            {podeCorrigir && (
              <Td>
                {editando !== d.id && (
                  <Button tamanho="p" variante="fantasma" disabled={m.isPending} onClick={() => { setEditando(d.id); setValor(d.valor ?? ""); setJust(""); m.reset(); }} aria-label={`Corrigir ${d.campo}`}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
              </Td>
            )}
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

export function Verificacoes({ a }: { a: Analise }) {
  const tom = { conforme: "verde", nao_conforme: "vermelho", inconclusivo: "amarelo" } as const;
  return (
    <ul className="space-y-2 text-sm">
      {a.verificacoes.map((v) => (
        <li key={v.codigo} className="rounded-md border border-mt-borda bg-white p-3">
          <div className="flex flex-wrap items-center gap-2"><code className="text-xs">{v.codigo}</code><Badge tom={tom[v.resultado as keyof typeof tom] ?? "neutro"}>{v.resultado}</Badge></div>
          <p className="mt-1">{v.descricao}</p>
          {v.detalhe && <p className="text-xs text-mt-suave">{v.detalhe}</p>}
          {v.fonte && <p className="text-xs text-mt-suave">Fonte: {v.fonte}</p>}
        </li>
      ))}
      {!a.verificacoes.length && <li className="text-mt-suave">Sem verificações registradas.</li>}
    </ul>
  );
}

export function Evidencias({ m }: { m: MinutaInfo }) {
  const d = m.dicionario;
  return (
    <div className="space-y-3">
      <p className="text-sm text-mt-suave">Confira os trechos utilizados para preparar a resposta. Cobertura das fontes: <strong>{m.cobertura_evidencias}</strong>.</p>
      {d.fontes.map((f, i) => (
        <article key={`${f.identificador}-${i}`} className="rounded-md border border-mt-borda bg-white p-3 text-sm">
          <header className="flex flex-wrap items-center gap-2">
            <strong className="text-mt-azul">[{i + 1}] {f.titulo}</strong>
            {f.pagina && <Badge>p. {f.pagina}</Badge>}
            <Badge tom={f.situacao_vigencia === "vigente" ? "verde" : "amarelo"}>{f.situacao_vigencia}</Badge>
            {f.url && <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-mt-azul underline">abrir <ExternalLink className="h-3 w-3" aria-hidden /></a>}
          </header>
          <blockquote className="mt-2 border-l-4 border-mt-verde pl-3 text-mt-suave">{f.trecho}</blockquote>
          {f.pontuacao != null && <details className="mt-2 text-xs text-mt-suave"><summary className="cursor-pointer">Detalhes da busca</summary>Pontuação de recuperação: {f.pontuacao.toFixed(4)} (RRF; não representa probabilidade de acerto).</details>}
        </article>
      ))}
      {!d.fontes.length && <Alerta tipo="aviso">Nenhuma evidência recuperada — a minuta deve indicar encaminhamento à análise humana.</Alerta>}
    </div>
  );
}

export function Dicionario({ m }: { m: MinutaInfo }) {
  const d = m.dicionario;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <p><strong>Resultado proposto:</strong> {d.resultado_proposto?.tipo.replaceAll("_", " ") ?? "—"}</p>
        <p><strong>Cobertura:</strong> {d.resultado_proposto?.cobertura_evidencias ?? "—"}</p>
        <p className="sm:col-span-2"><strong>Resumo:</strong> {d.resultado_proposto?.resumo}</p>
        <p><strong>Modelo:</strong> {d.modelo}</p><p><strong>Prompt:</strong> {d.versao_prompt}</p>
      </div>
      <Tabela legenda="Dados verificados (dicionário RF10)">
        <thead><tr><Th>Campo</Th><Th>Valor</Th><Th>Origem</Th></tr></thead>
        <tbody>
          {Object.entries(d.dados_extraidos).map(([k, v]) => (
            <tr key={k}><Td className="font-semibold">{k}</Td><Td>{String(v.valor ?? "—")}</Td><Td className="text-xs">{v.origem}{v.documento ? ` · ${v.documento}` : ""}{v.pagina ? ` · p. ${v.pagina}` : ""}</Td></tr>
          ))}
        </tbody>
      </Tabela>
      {!!d.pendencias.length && (
        <div><p className="font-bold text-mt-azul">Pendências</p><ul className="list-disc pl-5">{d.pendencias.map((p) => <li key={p.descricao}>{p.descricao}</li>)}</ul></div>
      )}
      <details className="rounded-md border border-mt-borda bg-white p-3">
        <summary className="cursor-pointer font-semibold text-mt-azul">JSON completo do dicionário (contrato v1.0)</summary>
        <pre className="mt-2 max-h-96 overflow-auto text-xs">{JSON.stringify(d, null, 2)}</pre>
      </details>
    </div>
  );
}

export function Diff({ antes, depois }: { antes: string; depois: string }) {
  const linhas = diffLinhas(antes, depois);
  return (
    <pre className="max-h-[32rem] overflow-auto rounded-md border border-mt-borda bg-white p-3 text-xs leading-relaxed" aria-label="Diferenças entre versões">
      {linhas.map((l, i) => (
        <div key={i} className={cn(l.tipo === "adicionada" && "bg-emerald-100 text-emerald-950", l.tipo === "removida" && "bg-red-100 text-red-950 line-through")}>
          <span aria-hidden>{l.tipo === "adicionada" ? "+ " : l.tipo === "removida" ? "- " : "  "}</span>
          <span className="sr-only">{l.tipo === "adicionada" ? "adicionada: " : l.tipo === "removida" ? "removida: " : ""}</span>
          {l.texto || " "}
        </div>
      ))}
    </pre>
  );
}

