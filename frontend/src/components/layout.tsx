import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  Bot,
  ClipboardCheck,
  Contrast,
  FileBarChart,
  Gauge,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Settings,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import { inicioDoPerfil, useAuth } from "@/auth/AuthContext";
import { PreviaWidget } from "@/components/PreviaWidget";
import { QrCadastro } from "@/components/QrCadastro";
import { VLibras } from "@/components/VLibras";
import { api } from "@/lib/api";
import type { Notificacao } from "@/lib/tipos";
import { NOMES_PERFIS } from "@/lib/tipos";
import { cn } from "@/lib/utils";

export function AvisoAcademico() {
  return (
    <div className="bg-amber-100 px-4 py-1.5 text-center text-xs font-semibold text-amber-950" role="note">
      Ambiente acadêmico — protótipo NÃO oficial, sem vínculo com o MTPrev. Utilize somente dados fictícios.
    </div>
  );
}

function BarraAcessibilidade() {
  const [escala, setEscala] = useState(100);
  const aplicar = (v: number) => {
    const n = Math.min(150, Math.max(90, v));
    setEscala(n);
    document.documentElement.style.setProperty("--escala-fonte", `${n}%`);
  };
  const item = "px-2 hover:underline";
  // Barra superior no estilo "navTopo" do portal: links pequenos em caixa alta, cor #004C6C, separados por traço.
  return (
    <div className="bg-white text-xs uppercase text-mt-petroleo">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-y-1 px-4 pt-2">
        <a href="#conteudo" className="sr-only-focusable mr-auto rounded bg-mt-petroleo px-2 py-1 text-white">
          Ir para o conteúdo
        </a>
        <Link to="/ajuda" className={cn(item, "border-r border-mt-petroleo")}>Ajuda</Link>
        <Link to="/privacidade" className={cn(item, "border-r border-mt-petroleo")}>Privacidade</Link>
        <span className="flex items-center gap-1 pl-2" aria-label="Recursos de acessibilidade">
          <Link to="/acessibilidade" className="hover:underline">Acessibilidade:</Link>
          <button className="px-1 font-bold normal-case" onClick={() => aplicar(escala - 10)} aria-label="Diminuir fonte">-A</button>
          <button className="px-1 font-bold normal-case" onClick={() => aplicar(escala + 10)} aria-label="Aumentar fonte">+A</button>
          <button className="px-1 font-bold normal-case" onClick={() => aplicar(100)} aria-label="Fonte padrão">aA</button>
          <button className="px-1" onClick={() => document.documentElement.classList.toggle("alto-contraste")} aria-label="Alternar alto contraste">
            <Contrast className="h-4 w-4" aria-hidden />
          </button>
        </span>
      </div>
    </div>
  );
}

function Logo() {
  // Marca do MTPrev usada com autorização do usuário (projeto acadêmico); o aviso de ambiente não oficial permanece em todas as páginas.
  return (
    <Link to="/" className="flex items-center gap-4" aria-label="MTPrev Digital — página inicial">
      <img src="/logo-mtprev.png" alt="MTPrev" width={430} height={231} className="h-16 w-auto md:h-20" />
      <span className="hidden border-l-2 border-mt-verde pl-4 leading-tight sm:block">
        <span className="block text-2xl font-bold text-mt-petroleo">Digital</span>
        <span className="block text-xs text-mt-suave">TchapIA — Inteligência artificial a serviço do cidadão</span>
      </span>
    </Link>
  );
}

function SinoNotificacoes() {
  const { usuario } = useAuth();
  const q = useQuery({
    queryKey: ["notificacoes"],
    queryFn: () => api<Notificacao[]>("/notificacoes"),
    enabled: !!usuario,
    refetchInterval: 30_000,
  });
  const n = q.data?.filter((x) => !x.lida).length ?? 0;
  return (
    <Link to="/notificacoes" className="relative rounded p-2 hover:bg-mt-fundo" aria-label={`Notificações${n ? `: ${n} não lida(s)` : ""}`}>
      <Bell className="h-5 w-5" aria-hidden />
      {n > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-700 px-1 text-[10px] font-bold text-white">{n}</span>}
    </Link>
  );
}

export function Cabecalho() {
  const { usuario, sair } = useAuth();
  const nav = useNavigate();
  const [aberto, setAberto] = useState(false);
  const interno = usuario && !usuario.perfis.includes("CIDADAO");
  const links = [
    { to: "/servicos", r: "Serviços" },
    { to: "/assistente", r: "Assistente TchapIA" },
    { to: "/ajuda", r: "Ajuda" },
  ];
  const itemMenu = ({ isActive }: { isActive: boolean }) =>
    cn(
      "relative block px-4 py-3 text-sm font-semibold uppercase tracking-wider text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10",
      "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-mt-verde-menta after:transition-transform hover:after:scale-x-100",
      isActive && "bg-white/10 text-mt-verde-menta after:scale-x-100",
    );
  return (
    <header>
      <BarraAcessibilidade />
      <div className="bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Logo />
          <div className="flex items-center gap-1 text-mt-petroleo">
            {usuario ? (
              <>
                <SinoNotificacoes />
                <Link to="/perfil" className="flex items-center gap-2 rounded p-2 text-sm font-semibold hover:bg-mt-fundo" aria-label="Meu perfil">
                  <User className="h-5 w-5" aria-hidden /> <span className="hidden max-w-40 truncate sm:inline">{usuario.nome}</span>
                </Link>
                <button
                  className="rounded p-2 hover:bg-mt-fundo"
                  aria-label="Sair"
                  onClick={async () => {
                    // Sai da rota protegida antes de limpar a sessão (evita o redirecionamento para o login).
                    nav("/");
                    await sair();
                  }}
                >
                  <LogOut className="h-5 w-5" aria-hidden />
                </button>
              </>
            ) : (
              <Link to="/entrar" className="rounded bg-mt-azul-acao px-5 py-2 text-sm font-semibold text-white hover:bg-mt-azul">
                Entrar
              </Link>
            )}
            <button className="rounded p-2 md:hidden" onClick={() => setAberto(!aberto)} aria-expanded={aberto} aria-controls="menu-principal" aria-label="Menu">
              <Menu className="h-6 w-6" />
            </button>
          </div>
        </div>
      </div>
      {/* Faixa do menu com cara de tecnologia: gradiente verde MTPrev + malha blueprint e fio luminoso na base. */}
      <nav id="menu-principal" aria-label="Menu principal" className={cn("faixa-tech relative text-white shadow-md", aberto ? "block" : "hidden md:block")}>
        <ul className="mx-auto flex max-w-6xl flex-col px-4 md:flex-row md:items-stretch">
          <li className="md:border-r md:border-white/10">
            <NavLink to="/" end onClick={() => setAberto(false)} className={itemMenu}>Início</NavLink>
          </li>
          {links.map((l) => (
            <li key={l.to} className="md:border-r md:border-white/10">
              <NavLink to={l.to} onClick={() => setAberto(false)} className={itemMenu}>{l.r}</NavLink>
            </li>
          ))}
          {usuario && (
            <li>
              <NavLink to={interno ? inicioDoPerfil(usuario) : "/minhas-solicitacoes"} onClick={() => setAberto(false)} className={itemMenu}>
                {interno ? "Painel" : "Minhas solicitações"}
              </NavLink>
            </li>
          )}
        </ul>
        <div className="fio-luz pointer-events-none absolute inset-x-0 bottom-0 h-px" aria-hidden />
      </nav>
    </header>
  );
}

export function Rodape() {
  return (
    <footer className="bg-mt-verde-6 text-sm text-white">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-3">
        <div>
          <p className="font-bold text-white">MTPrev Digital</p>
          <p className="mt-1">Protótipo acadêmico (projeto final{" "}
            <a href="https://risc.unemat.br/ficdev/" target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2 hover:text-mt-verde">FIC_DEV</a>). Não é canal oficial do Mato Grosso Previdência.</p>
        </div>
        <div>
          <p className="font-bold text-white">Institucional</p>
          <ul className="mt-1 space-y-1">
            <li><Link className="hover:underline" to="/privacidade">Política de privacidade</Link></li>
            <li><Link className="hover:underline" to="/acessibilidade">Acessibilidade</Link></li>
            <li><Link className="hover:underline" to="/ajuda">Central de ajuda</Link></li>
          </ul>
        </div>
        <div>
          <p className="font-bold text-white">Canal oficial</p>
          <p className="mt-1">
            Para atendimento real, utilize o portal oficial:{" "}
            <a className="font-semibold underline" href="https://www.mtprev.mt.gov.br/" target="_blank" rel="noreferrer">
              mtprev.mt.gov.br
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}

export function LayoutPortal() {
  return (
    <div className="flex min-h-screen flex-col">
      <AvisoAcademico />
      <Cabecalho />
      <main id="conteudo" tabIndex={-1} className="flex-1">
        <Outlet />
      </main>
      <Rodape />
      <PreviaWidget />
      <VLibras />
      <QrCadastro />
    </div>
  );
}

export function Pagina({ titulo, descricao, acoes, children, largura = "max-w-6xl" }: { titulo: string; descricao?: ReactNode; acoes?: ReactNode; children: ReactNode; largura?: string }) {
  return (
    <>
      {/* Faixa de título com cara de tecnologia: gradiente verde MTPrev + malha blueprint e fio luminoso na base. */}
      <div className="faixa-tech relative text-white">
        <div className={cn("mx-auto flex flex-wrap items-center justify-between gap-3 px-4 py-5", largura)}>
          <div>
            <h1 className="border-l-4 border-mt-verde-menta pl-3 text-2xl font-bold uppercase tracking-wide md:text-[1.7rem]">{titulo}</h1>
            {descricao && <div className="mt-1 pl-3 text-sm font-medium text-white/80">{descricao}</div>}
          </div>
          {acoes}
        </div>
        <div className="fio-luz pointer-events-none absolute inset-x-0 bottom-0 h-px" aria-hidden />
      </div>
      <div className={cn("mx-auto px-4 py-8", largura)}>{children}</div>
    </>
  );
}

// ------------------------------------------------------------------ painel interno
const ITENS_PAINEL = [
  { to: "/painel/dashboard", r: "Visão geral", icone: LayoutDashboard, perm: "dashboard:ver" },
  { to: "/painel/aprovacoes", r: "Aprovações", icone: ClipboardCheck, perm: "revisao_individual:decidir" },
  { to: "/painel/inteligencia", r: "Central de IA · ao vivo", icone: Bot, perm: "processamento:monitorar" },
  { to: "/painel/solicitacoes", r: "Solicitações", icone: Inbox, perm: "solicitacao:ler_todas" },
  { to: "/painel/atuarial", r: "Gestão atuarial", icone: Scale, perm: "dashboard:ver" },
  { to: "/painel/bancos", r: "Banco Central — Robô de Investimento", icone: Bot, perm: "dashboard:ver" },
  { to: "/painel/relatorios", r: "Relatórios", icone: FileBarChart, perm: "relatorio:ler" },
  { to: "/painel/acervo", r: "Acervo (RAG)", icone: BookOpen, perm: "acervo:ler" },
  { to: "/painel/agente", r: "Agente e operação", icone: Gauge, perm: "processamento:monitorar" },
  { to: "/painel/auditoria", r: "Auditoria", icone: ShieldCheck, perm: "auditoria:ler" },
  { to: "/painel/usuarios", r: "Usuários", icone: Users, perm: "usuario:gerenciar" },
  { to: "/painel/configuracoes", r: "Serviços e parâmetros", icone: Settings, perm: "parametros:configurar" },
];

export function LayoutPainel() {
  const { usuario, pode } = useAuth();
  const itens = ITENS_PAINEL.filter((i) => pode(i.perm));
  return (
    <div className="flex min-h-screen flex-col">
      <AvisoAcademico />
      <Cabecalho />
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 lg:flex-row">
        <aside className="lg:w-60 lg:shrink-0" aria-label="Navegação do painel">
          <div className="overflow-hidden rounded-2xl border border-mt-borda bg-white shadow-sm ring-1 ring-black/5">
            <div className="faixa-tech px-4 py-3 text-white">
              <p className="text-xs font-bold uppercase tracking-wide">
                {usuario?.nome} <span className="mt-0.5 block font-normal normal-case text-white/70">{usuario?.perfis.map((p) => NOMES_PERFIS[p]).join(", ")}</span>
              </p>
            </div>
            <ul className="flex flex-row flex-wrap gap-1 p-3 lg:flex-col">
              {itens.map((i) => (
                <li key={i.to}>
                  <NavLink to={i.to} className={({ isActive }) => cn("flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-mt-azul transition-all hover:bg-mt-fundo", isActive && "bg-gradient-to-r from-mt-verde-escuro to-mt-verde text-white shadow-sm hover:from-mt-verde-escuro hover:to-mt-verde")}>
                    <i.icone className="h-4 w-4" aria-hidden /> {i.r}
                  </NavLink>
                </li>
              ))}
              <li>
                <NavLink to="/assistente" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-mt-azul transition-all hover:bg-mt-fundo">
                  <Bot className="h-4 w-4" aria-hidden /> Assistente TchapIA
                </NavLink>
              </li>
            </ul>
          </div>
        </aside>
        <main id="conteudo" tabIndex={-1} className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
      <Rodape />
      <VLibras />
    </div>
  );
}

export function TituloPainel({ titulo, descricao, acoes }: { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-stretch gap-3">
        <span aria-hidden className="w-1.5 shrink-0 rounded-full bg-gradient-to-b from-mt-verde-menta via-mt-verde to-mt-verde-escuro" />
        <div>
          <h1 className="text-2xl font-bold uppercase tracking-wide text-mt-azul-acao">{titulo}</h1>
          {descricao && <p className="mt-1 text-sm text-mt-suave">{descricao}</p>}
        </div>
      </div>
      {acoes}
    </div>
  );
}

