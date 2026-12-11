import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Calculator, ChevronDown, ExternalLink, FileCheck2, Landmark, Search, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { RoboMascote } from "@/components/RoboMascote";
import { Pagina } from "@/components/layout";
import { Alerta, Badge, Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Carregando, Input, Vazio } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import type { Servico } from "@/lib/tipos";

const ICONES: Record<string, typeof Landmark> = { MTP01: Landmark, MTP02: Calculator, MTP03: FileCheck2, MTP04: BadgeCheck, MTP05: Search };

export function useServicos(busca?: string) {
  return useQuery({
    queryKey: ["servicos", busca ?? ""],
    queryFn: () => api<Servico[]>(`/servicos${busca ? `?busca=${encodeURIComponent(busca)}` : ""}`),
    staleTime: 5 * 60_000,
  });
}

function CartaoServico({ s }: { s: Servico; i?: number }) {
  const Icone = ICONES[s.codigo] ?? Landmark;
  // Card moderno: cantos arredondados, ícone em "tile", elevação e deslize no hover; mantém título em caixa alta (identidade MTPrev).
  return (
    <Link
      to={`/servicos/${s.codigo}`}
      className="group flex min-h-52 flex-col items-center justify-start rounded-2xl border border-mt-borda bg-white px-5 py-6 text-center text-mt-texto shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-mt-verde-escuro hover:shadow-lg focus-visible:-translate-y-1 focus-visible:shadow-lg"
    >
      <span className="grid h-16 w-16 place-items-center rounded-2xl bg-mt-verde/10 text-mt-verde-escuro transition-colors duration-200 group-hover:bg-mt-verde-escuro group-hover:text-white">
        <Icone className="h-8 w-8" aria-hidden />
      </span>
      <h3 className="mt-4 text-[13px] font-bold uppercase leading-4 tracking-wider">{s.nome}</h3>
      <p className="mt-2 line-clamp-2 text-xs text-mt-suave">{s.descricao}</p>
      <span className="mt-auto inline-flex items-center gap-1 pt-4 text-xs font-bold uppercase tracking-wide text-mt-verde-escuro">
        {s.disponibilidade === "indisponivel" ? "Indisponível" : s.gera_protocolo ? "Solicitar" : "Consultar"}
        <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" aria-hidden />
      </span>
    </Link>
  );
}

function TituloCategoria({ id, children }: { id?: string; children: React.ReactNode }) {
  // Cabeçalho de seção moderno: barra de acento verde + tipografia forte (evolução do ".categoria_titulo" do portal).
  return (
    <h2 id={id} className="flex items-center gap-3 text-2xl font-extrabold tracking-tight text-mt-texto">
      <span aria-hidden className="h-7 w-1.5 rounded-full bg-mt-verde" />
      {children}
    </h2>
  );
}

export function Inicio() {
  const [busca, setBusca] = useState("");
  const servicos = useServicos();
  const filtrados = (servicos.data ?? []).filter((s) => !busca || `${s.nome} ${s.descricao}`.toLowerCase().includes(busca.toLowerCase()));

  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-mt-verde-noite via-mt-verde-6 to-mt-verde-escuro text-white" aria-labelledby="banner-titulo">
        <div aria-hidden className="hero-grid pointer-events-none absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-mt-verde/25 blur-[120px]" />
        <div aria-hidden className="pointer-events-none absolute -right-28 -top-28 h-80 w-80 rounded-full bg-mt-verde-4/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/4 h-80 w-80 rounded-full bg-mt-verde/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-mt-verde/60 to-transparent" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 md:grid-cols-[1.1fr_0.9fr] md:py-20">
          <div>
            <Badge tom="amarelo" className="mb-4">Protótipo acadêmico não oficial</Badge>
            <h1 id="banner-titulo" className="text-4xl font-extrabold leading-[1.1] tracking-tight md:text-5xl">
              Atendimento previdenciário com{" "}
              <span className="text-mt-verde-menta">inteligência artificial</span> e revisão humana
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/85">
              Consulte serviços, registre solicitações com documentos, acompanhe seu protocolo e tire dúvidas com o TchapIA — sempre com fontes institucionais e decisão final por servidor responsável.
            </p>
            <form role="search" className="mt-7 flex max-w-xl gap-2" onSubmit={(e) => e.preventDefault()}>
              <label htmlFor="busca-servico" className="sr-only">Buscar serviço</label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mt-suave" aria-hidden />
                <Input id="busca-servico" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Busque um serviço: aposentadoria, simulação, averbação…" className="h-12 pl-11 text-base text-mt-texto" />
              </div>
              <Button type="submit" variante="destaque" tamanho="g" aria-label="Buscar">
                <Search className="h-5 w-5" />
              </Button>
            </form>
            <div className="mt-6">
              <Button asChild variante="destaque" tamanho="g"><Link to="/servicos">Ver serviços</Link></Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/85">
              <li className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-mt-verde-menta" aria-hidden /> Fontes oficiais citadas</li>
              <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-mt-verde-menta" aria-hidden /> Revisão humana</li>
              <li className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-mt-verde-menta" aria-hidden /> OCR e múltiplos formatos</li>
            </ul>
          </div>
          <div className="relative">
            <div className="mx-auto max-w-sm rounded-3xl border border-white/15 bg-white/10 p-8 text-center shadow-2xl backdrop-blur-md">
              <RoboMascote acenando className="mx-auto h-40 w-40" />
              <h2 className="mt-2 text-xl font-bold">Converse com o TchapIA</h2>
              <p className="mt-2 text-sm text-white/85">Assistente virtual do MTPrev Inteligente. Tire dúvidas por texto ou áudio, sempre com as fontes citadas.</p>
              <Button asChild variante="destaque" tamanho="g" className="mt-5 w-full"><Link to="/assistente">Falar com o TchapIA</Link></Button>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white" aria-labelledby="servicos-titulo">
       <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-6">
          <TituloCategoria id="servicos-titulo">Serviços previdenciários</TituloCategoria>
        </div>
        {servicos.isLoading && <Carregando />}
        {servicos.isError && <Alerta tipo="erro">Não foi possível carregar os serviços. {mensagemErro(servicos.error)}</Alerta>}
        {servicos.data && !filtrados.length && <Vazio titulo="Nenhum serviço encontrado para a busca." />}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {filtrados.map((s) => <CartaoServico key={s.codigo} s={s} />)}
        </div>
        <div className="mt-6 text-center">
          <Button asChild variante="contorno" className="border-mt-verde-escuro text-mt-verde-escuro hover:bg-mt-verde/10"><Link to="/servicos">Veja todos os serviços</Link></Button>
        </div>
       </div>
      </section>

      <section className="bg-mt-fundo" aria-labelledby="orientacoes-titulo">
       <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="mb-6"><TituloCategoria id="orientacoes-titulo">Orientações</TituloCategoria></div>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { t: "Como funciona", d: "Você registra o pedido e envia documentos. O agente TchapIA organiza as informações, verifica pendências e prepara uma minuta — que só é liberada após aprovação do gestor." },
            { t: "Documentos aceitos", d: "PDF (inclusive digitalizado), DOCX, XLSX, CSV, JSON, imagens e áudio. Cada arquivo é validado e recebe um código de integridade (SHA-256)." },
            { t: "Seus dados", d: "Use somente dados fictícios neste ambiente acadêmico. Consulte a política de privacidade para saber como as informações são tratadas." },
          ].map((o) => (
            <Card key={o.t} className="rounded-2xl shadow-sm transition-shadow duration-200 hover:shadow-md">
              <CardHeader><CardTitle className="flex items-center gap-2 text-base text-mt-verde-escuro"><span aria-hidden className="h-2 w-2 rounded-full bg-mt-verde" />{o.t}</CardTitle></CardHeader>
              <CardContent className="text-sm text-mt-suave">{o.d}</CardContent>
            </Card>
          ))}
        </div>
       </div>
      </section>
    </>
  );
}

export function Servicos() {
  const [busca, setBusca] = useState("");
  const q = useServicos(busca.length >= 3 ? busca : undefined);
  return (
    <Pagina titulo="Catálogo de serviços" descricao="Serviços previdenciários disponíveis neste protótipo, com documentos exigidos e fontes institucionais.">
      <div className="mb-5 max-w-md">
        <Campo id="busca-catalogo" rotulo="Filtrar serviços" ajuda="Digite ao menos 3 letras.">
          <Input id="busca-catalogo" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="ex.: averbação, análise documental" />
        </Campo>
      </div>
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && !q.data.length && <Vazio titulo="Nenhum serviço corresponde ao filtro." />}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {q.data?.map((s) => <CartaoServico key={s.codigo} s={s} />)}
      </div>
    </Pagina>
  );
}

export function ServicoDetalhe() {
  const { codigo = "" } = useParams();
  const q = useQuery({ queryKey: ["servico", codigo], queryFn: () => api<Servico>(`/servicos/${codigo}`) });
  if (q.isLoading) return <Carregando />;
  if (q.isError || !q.data) return <Pagina titulo="Serviço não encontrado"><Alerta tipo="erro">{mensagemErro(q.error)}</Alerta></Pagina>;
  const s = q.data;
  return (
    <Pagina
      titulo={s.nome}
      descricao={<span className="flex flex-wrap items-center gap-2">{s.codigo} · {s.categoria} {s.disponibilidade !== "disponivel" && <Badge tom="amarelo">{s.disponibilidade}</Badge>}</span>}
      acoes={
        s.gera_protocolo && s.disponibilidade !== "indisponivel" ? (
          <Button asChild variante="destaque"><Link to={`/solicitacoes/nova?servico=${s.codigo}`}>Solicitar este serviço</Link></Button>
        ) : (
          <Button asChild variante="contorno"><Link to="/minhas-solicitacoes">Minhas solicitações</Link></Button>
        )
      }
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>Sobre o serviço</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p>{s.descricao}</p>
              <p><strong>Quem pode solicitar:</strong> {s.publico_alvo.join("; ")}</p>
              {s.limitacoes && <Alerta tipo="aviso" titulo="Limitações">{s.limitacoes}</Alerta>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Documentos exigidos</CardTitle></CardHeader>
            <CardContent>
              {s.documentos_exigidos.length ? (
                <ul className="space-y-2 text-sm">
                  {s.documentos_exigidos.map((d) => (
                    <li key={d.tipo} className="flex flex-wrap items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-mt-verde-escuro" aria-hidden /> {d.rotulo}
                      {!d.obrigatorio && <Badge>opcional</Badge>}
                      {d.responsavel === "orgao_origem" && <Badge tom="azul">emitido pelo órgão de origem</Badge>}
                      {d.condicao && <Badge tom="amarelo">conforme o caso</Badge>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-mt-suave">Este serviço não exige documentos para orientação inicial.</p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Regras aplicadas</CardTitle></CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1 pl-5 text-sm">{s.regras.map((r) => <li key={r.codigo}><code className="text-xs">{r.codigo}</code> — {r.descricao}</li>)}</ul>
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle>Fontes institucionais</CardTitle><CardDescription>Versão do catálogo: {s.versao}</CardDescription></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {s.fontes.map((f) => (
                <li key={f.id}>
                  <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-mt-azul underline">
                    {f.titulo} <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </Pagina>
  );
}

// ------------------------------------------------------------------ institucionais
const FAQ = [
  { p: "Onde o gestor aprova os pedidos?", r: "Entre com a conta de Gestor e acesse Painel → Aprovações → Solicitações. Clique em Revisar e aprovar, confira os documentos e a resposta, preencha a justificativa e clique em Aprovar e enviar ao cidadão. Os relatórios ficam na aba Relatórios da mesma central." },
  { p: "Como cadastro outros cidadãos?", r: "Cada pessoa pode usar Criar conta na página de entrada. O gestor também pode acessar Painel → Usuários → Novo usuário e escolher Cidadão. Cada cidadão acompanha somente seus próprios pedidos." },
  { p: "O TchapIA decide meu pedido?", r: "Não. O TchapIA organiza informações e prepara uma minuta. Toda resposta sobre um caso individual só é liberada após aprovação do gestor, com registro na auditoria." },
  { p: "De onde vêm as respostas do assistente?", r: "De documentos institucionais públicos do portal do MTPrev indexados no acervo (páginas de serviço, cartilhas, checklists e requerimentos), com a página citada. Sem evidência suficiente, o assistente informa que não pode responder e oferece encaminhamento humano." },
  { p: "Quais arquivos posso enviar?", r: "PDF textual ou digitalizado (com OCR), DOCX, XLSX, CSV, JSON, TXT, imagens (PNG/JPG) e áudio (MP3, WAV, OGG, WEBM, M4A), até 15 MB cada." },
  { p: "O que significa 'Aguardando complementação'?", r: "Faltam documentos ou informações. Abra o protocolo, veja a lista de pendências e envie a complementação — o processamento é retomado automaticamente." },
  { p: "Posso usar meus dados reais?", r: "Não. Este é um protótipo acadêmico: use exclusivamente dados fictícios." },
  { p: "Como falo com uma pessoa?", r: "Peça 'atendimento humano' ao TchapIA ou registre uma solicitação formal. Para atendimento real, use os canais oficiais em mtprev.mt.gov.br." },
];

export function Ajuda() {
  return (
    <Pagina titulo="Central de ajuda" descricao="Perguntas frequentes sobre o uso do MTPrev Digital." largura="max-w-3xl">
      <div className="space-y-3">
        {FAQ.map((f) => (
          <details key={f.p} className="group overflow-hidden rounded-2xl border border-mt-borda bg-white shadow-sm ring-1 ring-black/5 transition-shadow open:shadow-md">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-gradient-to-r from-mt-verde-escuro to-mt-verde px-4 py-3.5 font-bold text-white transition-[filter] hover:brightness-110 marker:content-none [&::-webkit-details-marker]:hidden">
              <span>{f.p}</span>
              <ChevronDown className="h-5 w-5 shrink-0 text-mt-verde-menta transition-transform duration-200 group-open:rotate-180" aria-hidden />
            </summary>
            <p className="border-t-2 border-mt-verde-menta/40 px-4 py-4 text-sm leading-relaxed text-mt-texto">{f.r}</p>
          </details>
        ))}
      </div>
    </Pagina>
  );
}

export function Privacidade() {
  return (
    <Pagina titulo="Política de privacidade" descricao="Protótipo acadêmico — este texto descreve o tratamento implementado, sem declarar conformidade integral com a LGPD (que exigiria avaliação específica)." largura="max-w-3xl">
      <Card>
        <CardContent className="space-y-4 pt-5 text-sm leading-relaxed">
          <section><h2 className="font-bold text-mt-azul">Dados tratados</h2><p>Nome, e-mail, preferências de acessibilidade, dados informados nos formulários, documentos anexados e mensagens ao assistente. Use somente dados fictícios.</p></section>
          <section><h2 className="font-bold text-mt-azul">Finalidade</h2><p>Demonstrar o fluxo de atendimento previdenciário com apoio de IA e revisão humana, para fins acadêmicos.</p></section>
          <section><h2 className="font-bold text-mt-azul">Medidas de proteção implementadas</h2><ul className="list-disc pl-5"><li>Senhas com Argon2id; sessão com token de curta duração em memória e renovação por cookie HttpOnly.</li><li>Controle de acesso por perfil e por objeto: cada cidadão vê somente as próprias solicitações e conversas.</li><li>CPF, e-mail e credenciais mascarados em logs e na auditoria; minimização de dados enviados a provedores de IA.</li><li>Documentos com dados pessoais não integram o acervo institucional compartilhado.</li><li>Trilha de auditoria imutável com encadeamento por hash.</li></ul></section>
          <section><h2 className="font-bold text-mt-azul">Retenção</h2><p>Conversas com o assistente expiram automaticamente (padrão: 30 dias) e podem ser excluídas a qualquer momento pelo próprio usuário.</p></section>
          <section><h2 className="font-bold text-mt-azul">Provedores de IA</h2><p>Por padrão, o sistema opera sem provedor externo (modo extrativo local). Quando configurado um provedor (OpenAI ou Ollama), somente trechos minimizados e mascarados são enviados.</p></section>
        </CardContent>
      </Card>
    </Pagina>
  );
}

export function Acessibilidade() {
  return (
    <Pagina titulo="Acessibilidade" descricao="Recursos implementados para ampliar o acesso ao portal." largura="max-w-3xl">
      <Card>
        <CardContent className="space-y-3 pt-5 text-sm">
          <ul className="list-disc space-y-1 pl-5">
            <li>Ajuste do tamanho da fonte (A-, A, A+) e modo de alto contraste na barra superior; preferências salvas no seu perfil.</li>
            <li>Navegação completa por teclado, com foco visível e atalho “Ir para o conteúdo”.</li>
            <li>Estrutura semântica (cabeçalhos, regiões, rótulos de formulário) e mensagens de erro associadas aos campos.</li>
            <li>Gráficos do painel acompanhados de tabelas equivalentes em texto.</li>
            <li>Respostas do TchapIA podem ser ouvidas (síntese de voz do navegador) e perguntas podem ser feitas por áudio.</li>
            <li>Respeito à preferência do sistema por redução de movimento.</li>
          </ul>
          <p className="text-mt-suave">Encontrou uma barreira? Descreva-a ao TchapIA pedindo atendimento humano.</p>
        </CardContent>
      </Card>
    </Pagina>
  );
}

export function NaoEncontrado() {
  return (
    <Pagina titulo="Página não encontrada" largura="max-w-3xl">
      <p>O endereço acessado não existe. <Link to="/" className="text-mt-azul underline">Voltar ao início</Link>.</p>
    </Pagina>
  );
}
