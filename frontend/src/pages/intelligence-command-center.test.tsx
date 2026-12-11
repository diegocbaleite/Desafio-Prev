/** Fixtures de teste: não são eventos ou execuções inseridos no sistema real. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acompanharEventos, recuperarHistorico, type EventoAI } from "@/features/inteligencia/stream";
import { api } from "@/lib/api";
import { IntelligenceCommandCenter } from "./intelligence-command-center";

vi.mock("@/lib/api", async (original) => ({ ...await original<typeof import("@/lib/api")>(), api: vi.fn() }));
vi.mock("@/features/inteligencia/stream", async (original) => ({ ...await original<typeof import("@/features/inteligencia/stream")>(), acompanharEventos: vi.fn(), recuperarHistorico: vi.fn() }));
vi.mock("@/features/inteligencia/operacoes", () => ({ OperacoesAI: () => null }));
vi.mock("@/features/inteligencia/apresentacao", () => ({ ApresentacaoAI: () => null }));

const atual = { id: "tentativa-2", solicitacao_id: "pedido", protocolo: "MTP-2026-000001", situacao: "executando", inicio: "2026-12-11T12:05:00Z", fim: null, plano: ["MTP02"], duracao_ms: null, tentativa: 2, tokens_entrada: null, tokens_saida: null, custo_estimado_usd: null, erro: null };
const anterior = { ...atual, id: "tentativa-1", situacao: "concluida", inicio: "2026-12-11T12:00:00Z", fim: "2026-12-11T12:02:00Z", duracao_ms: 2000, tentativa: 1 };
const ev = (id: string, tipo: string, execucao_id: string | null, horario: string): EventoAI => ({ id, tipo, execucao_id, solicitacao_id: "pedido", horario, ferramenta: "MTP02" });
const recente = ev("100", "TOOL_STARTED", atual.id, "2026-12-11T12:05:01Z");
const antiga = ev("1", "DRAFT_GENERATED", anterior.id, "2026-12-11T12:01:00Z");
const decisao = { ...ev("2", "HUMAN_REVIEW_APPROVED", null, "2026-12-11T12:04:00Z"), estado: "RESPONDIDA" };
const snapshot = () => ({ agente: "MTPREV.AI", gerado_em: "2026-12-11T12:05:02Z", cursor: "100", eventos: [recente], execucoes: [atual, anterior], documentos_processados: 4, documentos_rejeitados: 0, metricas: [], workflows: [], seguranca: [], disponibilidade: { postgresql: "conectado", n8n: "disponivel" }, indicadores: { pendencias_abertas: 2, aguardando_revisao: 3, respostas_aprovadas: 1, taxa_falhas: 0 }, seguranca_categorias: { prompt_injection: 0 } });

const clientes: QueryClient[] = [];
beforeEach(() => {
  vi.mocked(api).mockReset(); vi.mocked(acompanharEventos).mockReset(); vi.mocked(recuperarHistorico).mockReset();
  vi.mocked(api).mockResolvedValue(snapshot());
  vi.mocked(recuperarHistorico).mockImplementation(async (e) => ({ eventos: e.id === anterior.id ? [antiga, decisao, recente] : [recente], truncado: false }));
  vi.mocked(acompanharEventos).mockImplementation(async (_cursor, signal, _receber, conectado) => {
    conectado?.();
    await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
  });
});
afterEach(() => { cleanup(); for (const cliente of clientes) cliente.clear(); clientes.length = 0; });
function montar(url = "/painel/inteligencia") {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } }); clientes.push(cliente);
  return render(<QueryClientProvider client={cliente}><MemoryRouter initialEntries={[url]}><IntelligenceCommandCenter /></MemoryRouter></QueryClientProvider>);
}

describe("Command Center com eventos persistidos", () => {
  it("troca o histórico da tentativa sem reconectar SSE ou misturar a tentativa atual", async () => {
    montar();
    await screen.findByRole("heading", { name: "Intelligence Command Center" });
    await waitFor(() => expect(acompanharEventos).toHaveBeenCalledTimes(1));
    expect(vi.mocked(acompanharEventos).mock.calls[0]?.[0]).toBe("100");
    const eventos = screen.getByRole("list", { name: "Eventos reais do agente" });
    expect(within(eventos).getByText("Ferramenta iniciada")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Selecionar execução" }), { target: { value: anterior.id } });
    await waitFor(() => expect(within(eventos).getByText("Minuta gerada")).toBeInTheDocument());
    expect(within(eventos).getByText("Aprovação humana registrada")).toBeInTheDocument();
    expect(within(eventos).queryByText("Ferramenta iniciada")).not.toBeInTheDocument();
    expect(acompanharEventos).toHaveBeenCalledTimes(1);
    expect(recuperarHistorico).toHaveBeenCalledWith(expect.objectContaining({ id: anterior.id }), expect.any(AbortSignal));
  });

  it("não conclui etapas a partir do plano e mantém o custo indisponível sem consumo inventado", async () => {
    montar();
    await screen.findByRole("heading", { name: "Etapas da execução" });
    expect(screen.getByText("0 de 1 etapa(s) confirmada(s)")).toBeInTheDocument();
    expect(screen.getByText("Métrica do provedor indisponível")).toBeInTheDocument();
    expect(screen.getByText("Consumo do Agent n8n não agregado")).toBeInTheDocument();
    expect(screen.queryByText(/Estimativa: US\$/)).not.toBeInTheDocument();
  });

  it("seleciona o pedido da URL e permite escolher outra tentativa depois", async () => {
    montar("/painel/inteligencia?solicitacao=pedido");
    const seletor = await screen.findByRole("combobox", { name: "Selecionar execução" });
    expect(api).toHaveBeenCalledWith("/agente/command-center?solicitacao_id=pedido");
    expect(seletor).toHaveValue(atual.id);
    fireEvent.change(seletor, { target: { value: anterior.id } });
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Selecionar execução" })).toHaveValue(anterior.id));
    await waitFor(() => expect(recuperarHistorico).toHaveBeenCalledWith(expect.objectContaining({ id: anterior.id }), expect.any(AbortSignal)));
    expect(acompanharEventos).toHaveBeenCalledTimes(1);
  });

  it("não substitui o pedido da URL por outra execução se ainda não há execução registrada", async () => {
    vi.mocked(api).mockResolvedValue({ ...snapshot(), execucoes: [{ ...atual, solicitacao_id: "outro-pedido", protocolo: "MTP-2026-000999" }] });
    montar("/painel/inteligencia?solicitacao=pedido-sem-execucao");
    await screen.findByText("Nenhuma execução registrada para a solicitação informada.", { exact: false });
    expect(screen.getByText("Sem execução registrada")).toBeInTheDocument();
    expect(screen.queryByText("MTP-2026-000999")).not.toBeInTheDocument();
    expect(recuperarHistorico).not.toHaveBeenCalled();
  });

  it("informa falha de tela cheia sem inventar execução ou lançar rejeição não tratada", async () => {
    montar();
    const botao = await screen.findByRole("button", { name: "Abrir central em tela cheia" });
    fireEvent.click(botao);
    await screen.findByText("Este navegador não disponibiliza tela cheia. Use F11 para ampliar a apresentação.");
    expect(screen.getByRole("heading", { name: "Intelligence Command Center" })).toBeInTheDocument();
  });

  it("não mantém cálculo anterior como vigente após uma interrupção por contradição", async () => {
    vi.mocked(recuperarHistorico).mockResolvedValueOnce({ eventos: [
      { ...ev("101", "WORKFLOW_COMPLETED", atual.id, "2026-12-11T12:05:10Z"), resultado: { servico: "MTP02", calculo: { regra: "fixture anterior" }, interrompida: false } },
      { ...ev("102", "WORKFLOW_COMPLETED", atual.id, "2026-12-11T12:05:12Z"), resultado: { servico: "MTP02", calculo: null, interrompida: true, contradicoes: [{ codigo: "TEMPOS_INCONSISTENTES", descricao: "O tempo no cargo supera o tempo total de serviço público." }], dependencias: [{ ferramenta: "MTP03", estado: "complementacao" }] } },
    ], truncado: false });
    montar();
    await screen.findAllByText("O tempo no cargo supera o tempo total de serviço público.", { exact: false });
    expect(screen.getByText("MTP02: análise interrompida para complementação ou conferência humana.")).toBeInTheDocument();
    expect(screen.getByText("MTP02 verificou os resultados de MTP03 antes de prosseguir.")).toBeInTheDocument();
    expect(screen.queryByText("Resultado da simulação validada pelo Python")).not.toBeInTheDocument();
  });

  it("mantém o estado vazio sem animações quando ainda não há execuções", async () => {
    vi.mocked(api).mockResolvedValue({ ...snapshot(), execucoes: [], eventos: [] });
    const { container } = montar();
    await screen.findByText("Sem execução registrada");
    expect(screen.getByText("Nenhum evento registrado para esta execução. Os registros anteriores à implantação não são recriados.")).toBeInTheDocument();
    expect(container.querySelector(".ai-edge.executando")).toBeNull();
    expect(recuperarHistorico).not.toHaveBeenCalled();
  });

  it("exibe duração indisponível sem transformar ausência de medição em zero", async () => {
    vi.mocked(api).mockResolvedValue({ ...snapshot(), metricas: [{ ferramenta: "MTP02", execucoes: 2, sucessos: 0, falhas: 1, taxa_sucesso: 0, tempo_medio_ms: null }] });
    montar();
    const linha = await screen.findByRole("row", { name: /MTP02/ });
    const valores = within(linha).getAllByRole("cell").map((c) => c.textContent);
    expect(valores).toEqual(["MTP02", "2", "0.0%", "1", "50.0%", "1", "—"]);
  });
});
