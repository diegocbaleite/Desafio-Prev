import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { LayoutPainel, LayoutPortal } from "@/components/layout";
import { Alerta, Carregando } from "@/components/ui";
import { ErroApi } from "@/lib/api";
import { Assistente, Complementacao, EnvioDocumentos, MinhasSolicitacoes, Notificacoes, NovaSolicitacao, Perfil, RespostaAprovada, SolicitacaoDetalhePagina } from "@/pages/cidadao";
import { Cadastro, Entrar, RecuperarSenha } from "@/pages/conta";
import { CentralAprovacoes, PedidoGestor, SolicitacoesGestor } from "@/pages/atendimento-gestor";
import { Acervo, Agente, Auditoria, Configuracoes, Dashboard, Usuarios } from "@/pages/painel-gestao";
import { RelatorioDetalhe, Relatorios } from "@/pages/relatorios-gestor";
import { IntelligenceCommandCenter } from "@/pages/intelligence-command-center";
import { GestaoAtuarial } from "@/pages/gestao-atuarial";
import { RoboBancos } from "@/pages/robo-bancos";
import { Acessibilidade, Ajuda, Inicio, NaoEncontrado, Privacidade, Servicos, ServicoDetalhe } from "@/pages/publico";

export function criarQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
        // Erros de autorização/validação não melhoram com nova tentativa.
        retry: (n, e) => !(e instanceof ErroApi && e.status < 500) && n < 2,
      },
    },
  });
}

/** Exige sessão (e, opcionalmente, uma permissão). A autorização real é sempre do backend. */
export function Protegida({ permissao, children }: { permissao?: string; children: ReactNode }) {
  const { usuario, carregando, pode } = useAuth();
  const local = useLocation();
  if (carregando) return <Carregando texto="Verificando sessão…" />;
  if (!usuario) return <Navigate to={`/entrar?proximo=${encodeURIComponent(local.pathname + local.search)}`} replace />;
  if (permissao && !pode(permissao))
    return <div className="mx-auto max-w-xl p-6"><Alerta tipo="erro" titulo="Acesso exclusivo do gestor">Entre com uma conta de Gestor para acessar o painel. Cidadãos acompanham seus pedidos em Minhas solicitações.</Alerta></div>;
  return <>{children}</>;
}

function AtendimentoLegado({ aprovacoes = false }: { aprovacoes?: boolean }) {
  const { id } = useParams();
  const local = useLocation();
  return <Navigate replace to={`${id ? `/painel/solicitacoes/${id}` : aprovacoes ? "/painel/aprovacoes" : "/painel/solicitacoes"}${local.search}`} />;
}

export function Rotas() {
  const p = (perm: string, el: ReactNode) => <Protegida permissao={perm}>{el}</Protegida>;
  const s = (el: ReactNode) => <Protegida>{el}</Protegida>;
  return (
    <Routes>
      <Route element={<LayoutPortal />}>
        <Route index element={<Inicio />} />
        <Route path="servicos" element={<Servicos />} />
        <Route path="servicos/:codigo" element={<ServicoDetalhe />} />
        <Route path="simulador" element={<Navigate to="/servicos" replace />} />
        <Route path="ajuda" element={<Ajuda />} />
        <Route path="privacidade" element={<Privacidade />} />
        <Route path="acessibilidade" element={<Acessibilidade />} />
        <Route path="entrar" element={<Entrar />} />
        <Route path="cadastro" element={<Cadastro />} />
        <Route path="recuperar-senha" element={<RecuperarSenha />} />
        <Route path="assistente" element={<Assistente />} />
        <Route path="minhas-solicitacoes" element={s(<MinhasSolicitacoes />)} />
        <Route path="solicitacoes/nova" element={s(<NovaSolicitacao />)} />
        <Route path="solicitacoes/:id" element={s(<SolicitacaoDetalhePagina />)} />
        <Route path="solicitacoes/:id/documentos" element={s(<EnvioDocumentos />)} />
        <Route path="solicitacoes/:id/complementar" element={s(<Complementacao />)} />
        <Route path="solicitacoes/:id/resposta" element={s(<RespostaAprovada />)} />
        <Route path="perfil" element={s(<Perfil />)} />
        <Route path="notificacoes" element={s(<Notificacoes />)} />
        <Route path="*" element={<NaoEncontrado />} />
      </Route>
      <Route path="painel" element={p("dashboard:ver", <LayoutPainel />)}>
        <Route index element={<Navigate to="/painel/dashboard" replace />} />
        <Route path="solicitacoes" element={p("solicitacao:ler_todas", <SolicitacoesGestor />)} />
        <Route path="solicitacoes/:id" element={p("minuta:ler", <PedidoGestor />)} />
        <Route path="aprovacoes" element={p("revisao_individual:decidir", <CentralAprovacoes />)} />
        <Route path="fila" element={<AtendimentoLegado />} />
        <Route path="fila/:id" element={<AtendimentoLegado />} />
        <Route path="revisao" element={<AtendimentoLegado aprovacoes />} />
        <Route path="revisao/:id" element={<AtendimentoLegado aprovacoes />} />
        <Route path="dashboard" element={p("dashboard:ver", <Dashboard />)} />
        <Route path="atuarial" element={p("dashboard:ver", <GestaoAtuarial />)} />
        <Route path="bancos" element={p("dashboard:ver", <RoboBancos />)} />
        <Route path="relatorios" element={p("relatorio:ler", <Relatorios />)} />
        <Route path="relatorios/:id" element={p("relatorio:ler", <RelatorioDetalhe />)} />
        <Route path="acervo" element={p("acervo:ler", <Acervo />)} />
        <Route path="agente" element={p("processamento:monitorar", <Agente />)} />
        <Route path="inteligencia" element={p("processamento:monitorar", <IntelligenceCommandCenter />)} />
        <Route path="auditoria" element={p("auditoria:ler", <Auditoria />)} />
        <Route path="usuarios" element={p("usuario:gerenciar", <Usuarios />)} />
        <Route path="configuracoes" element={p("parametros:configurar", <Configuracoes />)} />
      </Route>
    </Routes>
  );
}

const cliente = criarQueryClient();

export function App() {
  return (
    <QueryClientProvider client={cliente}>
      <BrowserRouter>
        <AuthProvider>
          <Rotas />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
