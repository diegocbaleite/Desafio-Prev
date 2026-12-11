import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "@/auth/AuthContext";
import { api } from "@/lib/api";
import type { Analise, Usuario } from "@/lib/tipos";
import { Rotas } from "@/App";

vi.mock("@/auth/AuthContext", async (original) => ({ ...await original<typeof import("@/auth/AuthContext")>(), useAuth: vi.fn() }));
vi.mock("@/lib/api", async (original) => ({ ...await original<typeof import("@/lib/api")>(), api: vi.fn() }));

const momento = "2026-12-11T12:00:00Z";
const gestor: Usuario = { id: "gestor", nome: "Gestor Exemplo", email: "gestor@demo.mtprev.example", perfis: ["GESTOR"], ativo: true, preferencias: null };
const resumo = { total: 1, aguardando_aprovacao: 1, relatorios_pendentes: 1, em_correcao: 0, aguardando_cidadao: 0, respondidas: 0, por_situacao: { AGUARDANDO_REVISAO: 1 } };
function analise(): Analise {
  const dicionario = { protocolo: "MTP-2026-000001", categoria: "MTP03", servico_nome: "Averbação", dados_extraidos: {}, verificacoes: [], fontes: [], pendencias: [], resultado_proposto: null, minuta_resposta: "Resposta preparada para orientar o cidadão.", versao: 2, modelo: "teste", versao_prompt: "v1", limitacoes: [], aviso: "Protótipo acadêmico" };
  return {
    solicitacao: { id: "sol1", protocolo: dicionario.protocolo, categoria: "MTP03", servico_nome: "Averbação", situacao: "AGUARDANDO_REVISAO", situacao_rotulo: "Aguardando aprovação do gestor", criado_em: momento, atualizado_em: momento, responsavel_nome: null, solicitante_nome: "Diego Exemplo", pendencias_abertas: 0, descricao: "Pedido de orientação para averbação.", dados_informados: {}, documentos: [], pendencias: [], pode_complementar: false, resposta_disponivel: false, possivel_duplicata: false, categoria_sugerida: null },
    acoes: { decidir: true, editar_minuta: true, corrigir_dados: true, reprocessar: false, assumir: true, orientacao: "Confira e decida." },
    minuta_vigente: { id: "minuta2", versao: 2, situacao: "aguardando_revisao", hash_conteudo: "b".repeat(64) },
    dados_extraidos: [], verificacoes: [], minutas: [{ id: "minuta2", versao: 2, situacao: "aguardando_revisao", autoria: "gestor", modelo: "teste", versao_prompt: "v1", cobertura_evidencias: "completa", hash_conteudo: "b".repeat(64), minuta_texto: dicionario.minuta_resposta, dicionario, criado_em: momento, revisoes: [] }],
  };
}

let dados: Analise;
const consultas: QueryClient[] = [];
function montar(rota: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  consultas.push(qc);
  return render(<QueryClientProvider client={qc}><MemoryRouter initialEntries={[rota]}><Rotas /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  dados = analise();
  vi.mocked(useAuth).mockReturnValue({ usuario: gestor, carregando: false, pode: () => true, tem: (p) => p === "GESTOR", entrar: vi.fn(), sair: vi.fn(), recarregar: vi.fn() });
  vi.mocked(api).mockReset();
  vi.mocked(api).mockImplementation(async (caminho) => {
    if (caminho === "/solicitacoes/sol1/analise") return dados;
    if (caminho === "/solicitacoes/resumo-gestao") return resumo;
    if (caminho.startsWith("/solicitacoes?")) return { itens: [dados.solicitacao], total: 1, pagina: 1, tamanho: 15 };
    if (caminho === "/relatorios/rel1/versoes") return [{ id: "rel1", versao: 1 }];
    if (caminho === "/relatorios/rel1") return { relatorio: { id: "rel1", titulo: "Relatório de exemplo", versao: 1, situacao: "aguardando_revisao", texto: "Texto do relatório com os indicadores conferidos pelo gestor responsável.", filtros: {}, modelo: "teste", limitacoes: "Dados fictícios." }, snapshot: { hash: "abc", dados: {}, criado_em: momento, versao_formulas: "v1" }, revisoes: [], numeros_fora_do_snapshot: [] };
    return [];
  });
});
afterEach(() => { cleanup(); consultas.splice(0).forEach((qc) => qc.clear()); vi.clearAllMocks(); });

describe("painel único do gestor", () => {
  it.each(["/painel/solicitacoes/sol1", "/painel/fila/sol1", "/painel/revisao/sol1"])("permite aprovar ao abrir o pedido por %s", async (rota) => {
    montar(rota);
    const botao = await screen.findByRole("button", { name: "Aprovar e enviar ao cidadão" });
    expect(botao).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: /Justificativa da decisão/ }), { target: { value: "Fontes e documentos conferidos." } });
    expect(botao).toBeEnabled();
    const anterior = vi.mocked(api).getMockImplementation()!;
    let concluir: (valor: unknown) => void = () => undefined;
    vi.mocked(api).mockImplementation((caminho, opcoes) => caminho.endsWith("/aprovar") ? new Promise((resolve) => { concluir = resolve; }) : anterior(caminho, opcoes));
    fireEvent.click(botao);
    await waitFor(() => expect(api).toHaveBeenCalledWith("/revisoes/individuais/sol1/aprovar", { method: "POST", json: { justificativa: "Fontes e documentos conferidos.", versao: 2, hash_conteudo: "b".repeat(64) } }));
    expect(screen.getByRole("button", { name: "Reprovar resposta" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Solicitar correção" })).toBeDisabled();
    dados = { ...dados, solicitacao: { ...dados.solicitacao, situacao: "RESPONDIDA", resposta_disponivel: true }, acoes: { ...dados.acoes, decidir: false } };
    concluir({ decisao: "aprovar" });
    expect(await screen.findByRole("link", { name: "Ver resposta publicada" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprovar e enviar ao cidadão" })).not.toBeInTheDocument();
  });

  it("exibe a central com solicitações e relatórios e um link direto no menu", async () => {
    montar("/painel/aprovacoes");
    expect(await screen.findByRole("heading", { name: "Central de aprovações" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Revisar e aprovar/i })).toHaveAttribute("href", "/painel/solicitacoes/sol1");
    expect(screen.getByRole("link", { name: "Aprovações" })).toHaveAttribute("href", "/painel/aprovacoes");
    expect(screen.getByRole("tab", { name: /Relatórios/ })).toBeInTheDocument();
  });

  it("mostra a orientação da próxima etapa quando os dados precisam ser reprocessados", async () => {
    dados.acoes = { ...dados.acoes, decidir: false, editar_minuta: false, reprocessar: true, orientacao: "Os dados foram corrigidos. Reprocesse o pedido para atualizar a resposta." };
    dados.solicitacao.situacao = "EM_CORRECAO";
    montar("/painel/solicitacoes/sol1");
    expect(await screen.findByRole("button", { name: "Reprocessar pedido" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprovar e enviar ao cidadão" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar resposta" })).not.toBeInTheDocument();
  });

  it("exige salvar ou cancelar uma edição de relatório antes de aprovar", async () => {
    montar("/painel/relatorios/rel1");
    const aprovar = await screen.findByRole("button", { name: "Aprovar e liberar PDF" });
    fireEvent.change(screen.getByRole("textbox", { name: /Justificativa/ }), { target: { value: "Indicadores conferidos." } });
    expect(aprovar).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Editar texto" }));
    expect(screen.queryByRole("button", { name: "Aprovar e liberar PDF" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar nova versão" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar edição" }));
    expect(screen.getByRole("button", { name: "Aprovar e liberar PDF" })).toBeEnabled();
  });

  it("remove o simulador da navegação pública e encaminha o endereço antigo aos serviços", async () => {
    montar("/simulador");
    expect(await screen.findByRole("heading", { name: /Serviços/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Simulador" })).not.toBeInTheDocument();
  });

  it("permite abrir a aba de relatórios da central", async () => {
    montar("/painel/aprovacoes");
    await userEvent.click(await screen.findByRole("tab", { name: /Relatórios/ }));
    expect(await screen.findByText("Nenhum relatório aguardando aprovação.")).toBeInTheDocument();
  });
});
