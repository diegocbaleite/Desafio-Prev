import { requisicao } from "@/lib/api";

export interface EventoAI {
  id: string; tipo: string; horario: string; solicitacao_id?: string | null; execucao_id?: string | null;
  protocolo?: string | null; ferramenta?: string; estado?: string; intencao?: string; duracao_ms?: number;
  resultado?: Record<string, unknown>; fontes?: FonteAI[]; pendencias?: string[] | number; [chave: string]: unknown;
}
export interface FonteAI { identificador: string; titulo: string; pagina: number | null; versao: number; versao_id: string; hash: string; url: string | null }
export interface ExecucaoAI {
  id: string; solicitacao_id: string | null; inicio: string;
}

export function mesclarEventos(anteriores: EventoAI[], novos: EventoAI[]): EventoAI[] {
  const unicos = new Map([...anteriores, ...novos].map((e) => [e.id, e]));
  return [...unicos.values()].sort((a, b) => BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0).slice(-600);
}

/** Parser incremental: mantém frames parciais e ignora heartbeats do transporte. */
export function parserSSE(receber: (e: EventoAI) => void) {
  let restante = "";
  return (texto: string) => {
    restante = (restante + texto).replace(/\r\n/g, "\n");
    let fim = restante.indexOf("\n\n");
    while (fim >= 0) {
      const bloco = restante.slice(0, fim); restante = restante.slice(fim + 2);
      const dados = bloco.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
      if (dados) { const e = JSON.parse(dados) as EventoAI; if (/^\d+$/.test(e.id) && e.tipo) receber(e); }
      fim = restante.indexOf("\n\n");
    }
  };
}

/** A tentativa tem seu próprio histórico. Decisões do mesmo pedido permanecem até a próxima tentativa. */
export function eventosDaExecucao(eventos: EventoAI[], execucao: ExecucaoAI, proximaTentativa?: string): EventoAI[] {
  const inicio = Date.parse(execucao.inicio);
  const fim = proximaTentativa ? Date.parse(proximaTentativa) : Infinity;
  return eventos.filter((e) => {
    if (e.execucao_id) return e.execucao_id === execucao.id;
    if (!execucao.solicitacao_id || e.solicitacao_id !== execucao.solicitacao_id) return false;
    const instante = Date.parse(e.horario);
    return instante >= inicio && instante < fim;
  });
}

export interface EtapaAI { ferramenta: string; previstas: number; concluidas: number; estado: "concluida" | "reaproveitada" | "executando" | "falha" | "planejada" | "nao_executada" }
/** O plano declara intenção; só um evento concluído/reaproveitado confirma resultado. */
export function resumirEtapas(plano: string[], eventos: EventoAI[], executando: boolean): EtapaAI[] {
  const previstas = new Map<string, number>();
  for (const item of plano) { const nome = item.split(":")[0]; if (nome) previstas.set(nome, (previstas.get(nome) ?? 0) + 1); }
  return [...previstas].map(([ferramenta, total]) => {
    const itens = eventos.filter((e) => e.ferramenta === ferramenta);
    const conclusoes = itens.filter((e) => e.tipo === "TOOL_COMPLETED").length;
    const workflows = itens.filter((e) => e.tipo === "WORKFLOW_COMPLETED").length;
    const reaproveitadas = itens.filter((e) => e.tipo === "TOOL_RESULT_REUSED").length;
    const concluidas = Math.min(total, Math.max(conclusoes, workflows) + reaproveitadas);
    const ultimo = itens.filter((e) => ["TOOL_STARTED", "TOOL_COMPLETED", "TOOL_FAILED", "WORKFLOW_COMPLETED", "WORKFLOW_FAILED", "TOOL_RESULT_REUSED", "RECOVERY_ATTEMPT"].includes(e.tipo)).at(-1);
    const estado = concluidas >= total ? (reaproveitadas && !conclusoes && !workflows ? "reaproveitada" : "concluida")
      : ultimo?.tipo.endsWith("FAILED") ? "falha"
      : executando && (ultimo?.tipo === "TOOL_STARTED" || ultimo?.tipo === "RECOVERY_ATTEMPT") ? "executando"
      : executando ? "planejada" : "nao_executada";
    return { ferramenta, previstas: total, concluidas, estado };
  });
}

export async function recuperarHistorico(execucao: ExecucaoAI, signal: AbortSignal) {
  const eventos: EventoAI[] = []; let cursor = "0";
  const limite = 1200;
  while (!signal.aborted && eventos.length < limite) {
    const filtro = new URLSearchParams({ once: "true", after: cursor, execucao_id: execucao.id });
    if (execucao.solicitacao_id) filtro.set("solicitacao_id", execucao.solicitacao_id);
    const r = await requisicao(`/agente/command-center/eventos?${filtro}`, { signal });
    const lote: EventoAI[] = [];
    parserSSE((e) => lote.push(e))(await r.text());
    eventos.push(...lote);
    if (lote.length < 200) return { eventos, truncado: false };
    const ultimo = lote.at(-1)?.id;
    if (!ultimo || BigInt(ultimo) <= BigInt(cursor)) throw new Error("Não foi possível avançar no histórico da execução.");
    cursor = ultimo;
  }
  return { eventos, truncado: true };
}

export async function acompanharEventos(cursor: string, signal: AbortSignal, receber: (e: EventoAI) => void, aoConectar: () => void = () => undefined) {
  const r = await requisicao(`/agente/command-center/eventos?after=${encodeURIComponent(cursor)}`, { signal });
  if (!r.body) throw new Error("Transmissão indisponível.");
  aoConectar();
  const reader = r.body.getReader(); const decoder = new TextDecoder(); const processar = parserSSE(receber);
  try { while (!signal.aborted) { const item = await reader.read(); if (item.done) break; processar(decoder.decode(item.value, { stream: true })); } }
  finally { reader.releaseLock(); }
}
