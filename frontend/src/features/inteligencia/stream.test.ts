import { describe, expect, it, vi } from "vitest";
import { acompanharEventos, eventosDaExecucao, mesclarEventos, parserSSE, recuperarHistorico, resumirEtapas, type EventoAI } from "./stream";
import { requisicao } from "@/lib/api";

vi.mock("@/lib/api", () => ({ requisicao: vi.fn() }));
const evento = (id: string): EventoAI => ({ id, tipo: "TOOL_COMPLETED", horario: "2026-12-11T12:00:00Z", ferramenta: "MTP03" });

describe("transmissão real do Command Center", () => {
  it("reconstitui frames fragmentados sem transformar heartbeat em evento", () => {
    const receber = vi.fn(); const consumir = parserSSE(receber);
    consumir(": heartbeat\n\n");
    consumir('id: 10\nevent: agente\ndata: {"id":"10","tipo":"TOOL_');
    expect(receber).not.toHaveBeenCalled();
    consumir('STARTED","horario":"agora"}\n\n');
    expect(receber).toHaveBeenCalledTimes(1);
    expect(receber).toHaveBeenCalledWith(expect.objectContaining({ id: "10", tipo: "TOOL_STARTED" }));
  });
  it("replay não duplica IDs e ordena sequências maiores que o limite preciso de Number", () => {
    const eventos = mesclarEventos([evento("9007199254740993"), evento("1")], [evento("9007199254740992"), evento("1")]);
    expect(eventos.map((e) => e.id)).toEqual(["1", "9007199254740992", "9007199254740993"]);
  });
  it("usa fetch autenticado e cursor, sem colocar tokens na URL", async () => {
    const receber = vi.fn(); const aberto = vi.fn(); const encoder = new TextEncoder();
    const response = new Response(new ReadableStream({ start(controller) {
      controller.enqueue(encoder.encode(`id: 3\nevent: agente\ndata: ${JSON.stringify(evento("3"))}\n\n`)); controller.close();
    } }), { headers: { "Content-Type": "text/event-stream" } });
    vi.mocked(requisicao).mockResolvedValueOnce(response);
    const signal = new AbortController().signal;
    await acompanharEventos("2", signal, receber, aberto);
    expect(requisicao).toHaveBeenCalledWith("/agente/command-center/eventos?after=2", { signal });
    expect(aberto).toHaveBeenCalledTimes(1); expect(receber).toHaveBeenCalledWith(evento("3"));
  });

  it("preserva CRLF quando os delimitadores são separados entre pacotes", () => {
    const receber = vi.fn(); const consumir = parserSSE(receber);
    consumir(`data: ${JSON.stringify(evento("12"))}\r`);
    consumir("\n\r");
    expect(receber).not.toHaveBeenCalled();
    consumir("\n");
    expect(receber).toHaveBeenCalledWith(evento("12"));
  });

  it("recupera páginas persistidas da tentativa sem depender da janela global", async () => {
    vi.mocked(requisicao).mockReset();
    const frame = (e: EventoAI) => `id: ${e.id}\nevent: agente\ndata: ${JSON.stringify(e)}\n\n`;
    const primeira = Array.from({ length: 200 }, (_, n) => frame(evento(String(n + 1)))).join("");
    vi.mocked(requisicao).mockResolvedValueOnce(new Response(primeira)).mockResolvedValueOnce(new Response(frame(evento("201"))));
    const signal = new AbortController().signal;
    const resultado = await recuperarHistorico({ id: "tentativa", solicitacao_id: "pedido", inicio: "2026-12-11T12:00:00Z" }, signal);
    expect(resultado.eventos).toHaveLength(201); expect(resultado.truncado).toBe(false);
    expect(requisicao).toHaveBeenNthCalledWith(1, "/agente/command-center/eventos?once=true&after=0&execucao_id=tentativa&solicitacao_id=pedido", { signal });
    expect(requisicao).toHaveBeenNthCalledWith(2, "/agente/command-center/eventos?once=true&after=200&execucao_id=tentativa&solicitacao_id=pedido", { signal });
  });

  it("isola tentativas e mantém somente decisões humanas do intervalo correto", () => {
    const atual = { id: "tentativa-1", solicitacao_id: "pedido", inicio: "2026-12-11T12:00:00Z" };
    const itens: EventoAI[] = [
      { ...evento("1"), execucao_id: "tentativa-1", solicitacao_id: "pedido" },
      { ...evento("2"), execucao_id: "tentativa-2", solicitacao_id: "pedido" },
      { ...evento("3"), tipo: "HUMAN_REVIEW_APPROVED", solicitacao_id: "pedido", horario: "2026-12-11T12:01:00Z" },
      { ...evento("4"), tipo: "HUMAN_REVIEW_APPROVED", solicitacao_id: "pedido", horario: "2026-12-11T12:06:00Z" },
      { ...evento("5"), solicitacao_id: "outro-pedido" },
    ];
    expect(eventosDaExecucao(itens, atual, "2026-12-11T12:05:00Z").map((e) => e.id)).toEqual(["1", "3"]);
    expect(eventosDaExecucao(itens, { ...atual, id: "gerencial", solicitacao_id: null })).toEqual([]);
  });

  it("não transforma plano ou recuperação iniciada em etapa concluída", () => {
    const etapas = resumirEtapas(["extrair_documento:a", "extrair_documento:b", "MTP02", "MTP03"], [
      { ...evento("1"), ferramenta: "extrair_documento" },
      { ...evento("2"), tipo: "TOOL_RESULT_REUSED", ferramenta: "MTP02" },
      { ...evento("3"), tipo: "RECOVERY_ATTEMPT", ferramenta: "MTP03" },
    ], true);
    expect(etapas[0]).toMatchObject({ ferramenta: "extrair_documento", previstas: 2, concluidas: 1, estado: "planejada" });
    expect(etapas[1]).toMatchObject({ ferramenta: "MTP02", estado: "reaproveitada" });
    expect(etapas[2]).toMatchObject({ ferramenta: "MTP03", concluidas: 0, estado: "executando" });
    expect(resumirEtapas(["MTP04"], [], false)[0]?.estado).toBe("nao_executada");
  });
});
