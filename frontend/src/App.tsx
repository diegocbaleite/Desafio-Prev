import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { AuthProvider, useAuth } from "@/auth/AuthContext";
import { LayoutPainel, LayoutPortal } from "@/components/layout";
import { Alerta, Carregando } from "@/components/ui";
import { ErroApi } from "@/lib/api";
import { Assistente, Complementacao, EnvioDocumentos, MinhasSolicitacoes, Notificacoes, NovaSolicitacao, Perfil, RespostaAprovada, SolicitacaoDetalhePagina } from "@/pages/cidadao";
import { Cadastro, Entrar, RecuperarSenha } from "@/pages/conta";
import { AnaliseSolicitacao, FilaAnalista, FilaRevisao } from "@/pages/painel-atendimento";
import { Acervo, Agente, Auditoria, Configuracoes, Dashboard, RelatorioDetalhe, Relatorios, Usuarios } from "@/pages/painel-gestao";
import { GestaoAtuarial } from "@/pages/gestao-atuarial";
import { RoboBancos } from "@/pages/robo-bancos";
import { Acessibilidade, Ajuda, Inicio, NaoEncontrado, Privacidade, Servicos, ServicoDetalhe, Simulador } from "@/pages/publico";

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
    return <div className="mx-auto max-w-xl p-6"><Alerta tipo="erro" titulo="Acesso negado">Seu perfil não tem a permissão necessária ({permissao}).</Alerta></div>;
  return <>{children}</>;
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
        <Route path="simulador" element={<Simulador />} />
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
      <Route path="painel" element={s(<LayoutPainel />)}>
        <Route index element={<Navigate to="/painel/fila" replace />} />
        <Route path="fila" element={p("solicitacao:ler_atribuida", <FilaAnalista />)} />
        <Route path="fila/:id" element={p("solicitacao:ler_atribuida", <AnaliseSolicitacao modo="analista" />)} />
        <Route path="revisao" element={p("revisao_individual:decidir", <FilaRevisao />)} />
        <Route path="revisao/:id" element={p("revisao_individual:decidir", <AnaliseSolicitacao modo="revisor" />)} />
        <Route path="dashboard" element={p("dashboard:ver", <Dashboard />)} />
        <Route path="atuarial" element={p("dashboard:ver", <GestaoAtuarial />)} />
        <Route path="bancos" element={p("dashboard:ver", <RoboBancos />)} />
        <Route path="relatorios" element={p("relatorio:ler", <Relatorios />)} />
        <Route path="relatorios/:id" element={p("relatorio:ler", <RelatorioDetalhe />)} />
        <Route path="acervo" element={p("acervo:ler", <Acervo />)} />
        <Route path="agente" element={p("processamento:monitorar", <Agente />)} />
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
