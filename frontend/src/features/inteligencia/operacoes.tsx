import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { api, mensagemErro } from "@/lib/api";

type Job = { id: string; ferramenta: string; situacao: string; tentativas: number; resultado: Record<string, unknown> };
type Monitor = { documento_id: string; estado: string; verificado_em: string | null };
export function OperacoesAI({ solicitacaoId }: { solicitacaoId?: string | null }) {
  const cliente = useQueryClient();
  const q = useQuery({ queryKey: ["ai-operacoes"], queryFn: () => api<{ workflows: Job[]; monitorados: Monitor[] }>("/agente/command-center"), refetchInterval: 8000 });
  const [documento, setDocumento] = useState("");
  const [mensagem, setMensagem] = useState("");
  const executar = useMutation({ mutationFn: async (tipo: string) => {
    if (tipo === "CADASTRAR") return api(`/agente/command-center/monitorados/${documento.trim()}`, { method: "POST" });
    return api<{ job_id: string }>("/agente/command-center/operacoes", { method: "POST", json: {
      tipo, chave_idempotencia: crypto.randomUUID(),
      ...(tipo === "RAG_INDEXAR" ? { documento_id: documento.trim() } : {}),
      ...(["REVISAO", "NOTIFICAR"].includes(tipo) ? { solicitacao_id: solicitacaoId } : {}),
    } });
  }, onSuccess: () => { setMensagem("Operação registrada. O resultado aparecerá após a execução real."); void cliente.invalidateQueries({ queryKey: ["ai-operacoes"] }); }, onError: (e) => setMensagem(mensagemErro(e)) });
  const recentes = q.data?.workflows.filter((j) => !/^MTP0[1-5]$/.test(j.ferramenta)).slice(0, 6) ?? [];
  return <section className="ai-panel ai-operations"><div className="ai-panel-heading"><h2>Operações administrativas</h2><Link to="/painel/acervo">Abrir acervo e autorizações →</Link></div>
    <div className="ai-operation-buttons">{([["MONITORAR", "Verificar fontes"], ["RELATORIO", "Gerar minuta gerencial"], ["AUDITAR", "Verificar auditoria"], ["RETOMAR", "Retomar falhas"]] as const).map(([tipo, nome]) => <button key={tipo} disabled={executar.isPending} onClick={() => executar.mutate(tipo)}>{nome}</button>)}<button disabled={!solicitacaoId || executar.isPending} onClick={() => executar.mutate("NOTIFICAR")}>Verificar aprovação e notificação</button></div>
    <details><summary>Monitoramento e indexação controlada</summary><p>Copie o identificador do documento no acervo. Só fontes HTTPS oficiais do MTPrev podem ser monitoradas. Autorize a versão no acervo antes de indexar.</p><label>Identificador do documento<input value={documento} onChange={(e) => setDocumento(e.target.value)} placeholder="UUID do documento no acervo" /></label><div className="ai-operation-buttons"><button disabled={!documento.trim() || executar.isPending} onClick={() => executar.mutate("CADASTRAR")}>Cadastrar monitoramento</button><button disabled={!documento.trim() || executar.isPending} onClick={() => executar.mutate("RAG_INDEXAR")}>Indexar versão autorizada</button></div><p>{q.data?.monitorados.length ?? 0} fonte(s) cadastrada(s). Verificação automática a cada hora.</p></details>
    {mensagem && <p role="status">{mensagem}</p>}
    {recentes.map((j) => <article className="ai-source" key={j.id}><strong>{j.ferramenta} · {j.situacao}</strong><small> Tentativas: {j.tentativas} · {j.id.slice(0, 8)}</small>{Object.keys(j.resultado).length > 0 && <details><summary>Resultado verificado</summary><pre>{JSON.stringify(j.resultado, null, 2)}</pre></details>}</article>)}
  </section>;
}
