import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, BadgeCheck, Bot, Calculator, ExternalLink, FileCheck2, HeartHandshake, Landmark, Search, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { z } from "zod";
import { useAuth } from "@/auth/AuthContext";
import { Pagina } from "@/components/layout";
import { Alerta, Badge, Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Carregando, Input, Select, Tabela, Td, Th, Vazio } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import type { Servico } from "@/lib/tipos";
import { PROTOCOLO_RE } from "@/lib/utils";

const ICONES: Record<string, typeof Landmark> = { MTP01: Landmark, MTP02: Calculator, MTP03: HeartHandshake, MTP04: FileCheck2, MTP05: BadgeCheck, MTP06: Users, MTP07: Users, MTP08: ShieldCheck, MTP09: FileCheck2, MTP10: Search };

export function useServicos(busca?: string) {
  return useQuery({
    queryKey: ["servicos", busca ?? ""],
    queryFn: () => api<Servico[]>(`/servicos${busca ? `?busca=${encodeURIComponent(busca)}` : ""}`),
    staleTime: 5 * 60_000,
  });
}

function CartaoServico({ s }: { s: Servico; i?: number }) {
  const Icone = ICONES[s.codigo] ?? Landmark;
  // Bloco no estilo ".service" do portal MTPrev: cinza, ícone em aro circular, título em caixa alta; hover azul #324688.
  return (
    <Link
      to={`/servicos/${s.codigo}`}
      className="group flex min-h-44 flex-col items-center justify-start bg-mt-bloco px-4 py-5 text-center text-mt-bloco-texto transition-colors hover:bg-mt-azul-titulo hover:text-white focus-visible:bg-mt-azul-titulo focus-visible:text-white"
    >
      <span className="grid h-20 w-20 place-items-center rounded-full border-2 border-mt-aro group-hover:border-white">
        <Icone className="h-9 w-9" aria-hidden />
      </span>
      <h3 className="mt-3 text-[13px] font-bold uppercase leading-4 tracking-wider">{s.nome}</h3>
      <p className="mt-2 line-clamp-2 text-xs opacity-90">{s.descricao}</p>
      <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-bold uppercase tracking-wide">
        {s.disponibilidade === "indisponivel" ? "Indisponível" : s.gera_protocolo ? "Solicitar" : "Consultar"}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </span>
    </Link>
  );
}

function TituloCategoria({ id, children }: { id?: string; children: React.ReactNode }) {
  // ".categoria_titulo" do portal: faixa na cor --color-01 (#38BA9B).
  return <h2 id={id} className="bg-mt-verde px-4 py-2 text-lg font-bold uppercase tracking-wide text-mt-noite">{children}</h2>;
}

export function Inicio() {
  const nav = useNavigate();
  const { usuario } = useAuth();
  const [busca, setBusca] = useState("");
  const [protocolo, setProtocolo] = useState("");
  const [erroProto, setErroProto] = useState<string | null>(null);
  const servicos = useServicos();
  const filtrados = (servicos.data ?? []).filter((s) => !busca || `${s.nome} ${s.descricao}`.toLowerCase().includes(busca.toLowerCase()));

  async function abrirProtocolo(e: React.FormEvent) {
    e.preventDefault();
    const p = protocolo.trim().toUpperCase();
    if (!PROTOCOLO_RE.test(p)) return setErroProto("Informe o protocolo no formato MTP-AAAA-NNNNNN.");
    if (!usuario) return nav(`/entrar?proximo=${encodeURIComponent(`/minhas-solicitacoes?busca=${p}`)}`);
    nav(`/minhas-solicitacoes?busca=${p}`);
  }

  return (
    <>
      <section className="bg-mt-petroleo text-white" aria-labelledby="banner-titulo">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-2 md:py-16">
          <div>
            <Badge tom="amarelo" className="mb-3">Protótipo acadêmico não oficial</Badge>
            <h1 id="banner-titulo" className="text-3xl font-extrabold leading-tight md:text-4xl">
              Atendimento previdenciário com <span className="text-mt-verde-5">inteligência artificial</span> e revisão humana
            </h1>
            <p className="mt-4 text-white/90">
              Consulte serviços, registre solicitações com documentos, acompanhe seu protocolo e tire dúvidas com o TchapIA — sempre com fontes institucionais e decisão final por servidor responsável.
            </p>
            <form role="search" className="mt-6 flex gap-2" onSubmit={(e) => e.preventDefault()}>
              <label htmlFor="busca-servico" className="sr-only">Buscar serviço</label>
              <Input id="busca-servico" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Busque um serviço: aposentadoria, pensão, CTC…" className="h-12 text-base" />
              <Button type="submit" variante="destaque" tamanho="g" aria-label="Buscar">
                <Search className="h-5 w-5" />
              </Button>
            </form>
          </div>
          <div className="grid gap-4">
            <Card className="text-mt-texto">
              <CardHeader>
                <CardTitle>Acesso rápido ao protocolo</CardTitle>
                <CardDescription>Acompanhe uma solicitação registrada.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={abrirProtocolo} className="flex gap-2">
                  <label htmlFor="protocolo-rapido" className="sr-only">Número do protocolo</label>
                  <Input id="protocolo-rapido" value={protocolo} onChange={(e) => { setProtocolo(e.target.value); setErroProto(null); }} placeholder="MTP-2026-000001" aria-invalid={!!erroProto} aria-describedby="protocolo-erro" />
                  <Button type="submit">Consultar</Button>
                </form>
                {erroProto && <p id="protocolo-erro" role="alert" className="mt-1 text-xs font-semibold text-red-700">{erroProto}</p>}
              </CardContent>
            </Card>
            <Card className="text-mt-texto">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Bot className="h-5 w-5 text-mt-verde-escuro" aria-hidden /> Atendimento inteligente</CardTitle>
                <CardDescription>Converse com o TchapIA por texto ou áudio.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variante="destaque"><Link to="/assistente">Falar com o TchapIA</Link></Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      <section className="bg-white" aria-labelledby="servicos-titulo">
       <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-5">
          <TituloCategoria id="servicos-titulo">Serviços previdenciários</TituloCategoria>
        </div>
        {servicos.isLoading && <Carregando />}
        {servicos.isError && <Alerta tipo="erro">Não foi possível carregar os serviços. {mensagemErro(servicos.error)}</Alerta>}
        {servicos.data && !filtrados.length && <Vazio titulo="Nenhum serviço encontrado para a busca." />}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {filtrados.map((s) => <CartaoServico key={s.codigo} s={s} />)}
        </div>
        <div className="mt-5 text-center">
          <Button asChild><Link to="/servicos">Veja mais serviços</Link></Button>
        </div>
       </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10" aria-labelledby="orientacoes-titulo">
        <div className="mb-4"><TituloCategoria id="orientacoes-titulo">Orientações</TituloCategoria></div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { t: "Como funciona", d: "Você registra o pedido e envia documentos. O agente TchapIA organiza as informações, verifica pendências e prepara uma minuta — que só é liberada após aprovação de um servidor revisor." },
            { t: "Documentos aceitos", d: "PDF (inclusive digitalizado), DOCX, XLSX, CSV, JSON, imagens e áudio. Cada arquivo é validado e recebe um código de integridade (SHA-256)." },
            { t: "Seus dados", d: "Use somente dados fictícios neste ambiente acadêmico. Consulte a política de privacidade para saber como as informações são tratadas." },
          ].map((o) => (
            <Card key={o.t} className="rounded-none border-t-4 border-t-mt-azul-titulo">
              <CardHeader><CardTitle className="text-base text-mt-azul-titulo">{o.t}</CardTitle></CardHeader>
              <CardContent className="text-sm text-mt-suave">{o.d}</CardContent>
            </Card>
          ))}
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
          <Input id="busca-catalogo" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="ex.: certidão, prova de vida" />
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
        s.codigo === "MTP02" ? (
          <Button asChild variante="destaque"><Link to="/simulador">Abrir simulador</Link></Button>
        ) : s.gera_protocolo && s.disponibilidade !== "indisponivel" ? (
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

// ------------------------------------------------------------------ simulador
const esquemaSim = z
  .object({
    sexo: z.enum(["feminino", "masculino"]),
    categoria_servidor: z.enum(["geral", "professor", "policial", "agentes_nocivos", "pessoa_com_deficiencia"]),
    data_nascimento: z.string().min(1, "Informe a data de nascimento."),
    data_ingresso_servico_publico: z.string().min(1, "Informe a data de ingresso."),
    tempo_contribuicao_anos: z.coerce.number().min(0).max(60),
    tempo_servico_publico_anos: z.coerce.number().min(0).max(60),
    tempo_cargo_anos: z.coerce.number().min(0).max(60),
    tempo_contribuicao_em_21_08_2020_anos: z.union([z.literal(""), z.coerce.number().min(0).max(60)]).optional(),
  })
  .refine((d) => d.tempo_cargo_anos <= d.tempo_servico_publico_anos, { path: ["tempo_cargo_anos"], message: "Não pode exceder o tempo de serviço público." })
  .refine((d) => d.tempo_servico_publico_anos <= d.tempo_contribuicao_anos, { path: ["tempo_servico_publico_anos"], message: "Não pode exceder o tempo total de contribuição." });
type EntradaSim = z.input<typeof esquemaSim>;

interface ResultadoSim {
  situacao: string;
  data_referencia: string;
  grupo_regras: string;
  regras: { codigo: string; nome: string; fundamento: string; atende: boolean | null; projecao_data: string | null; observacoes: string[]; requisitos: { nome: string; exigido: string; informado: string; atende: boolean | null; pagina: number; observacao: string | null }[] }[];
  premissas: string[];
  limitacoes: string[];
  fonte: { id: string; titulo: string };
  versao_regras: string;
  aviso: string;
}

function Atende({ v }: { v: boolean | null }) {
  return v === null ? <Badge tom="amarelo">inconclusivo</Badge> : v ? <Badge tom="verde">atende</Badge> : <Badge tom="vermelho">não atende</Badge>;
}

export function Simulador() {
  const f = useForm<EntradaSim>({ resolver: zodResolver(esquemaSim), defaultValues: { sexo: "feminino", categoria_servidor: "geral" } });
  const sim = useMutation({
    mutationFn: (d: z.output<typeof esquemaSim>) =>
      api<ResultadoSim>("/simulacao/aposentadoria", {
        method: "POST",
        json: { ...d, tempo_contribuicao_em_21_08_2020_anos: d.tempo_contribuicao_em_21_08_2020_anos === "" ? null : d.tempo_contribuicao_em_21_08_2020_anos },
      }),
  });
  const e = f.formState.errors;
  const r = sim.data;
  return (
    <Pagina titulo="Simulador de aposentadoria" descricao="Simulação orientativa e determinística baseada na Cartilha MTPrev (fev/2026). Não usa IA e não constitui reconhecimento de direito.">
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Seus dados (fictícios)</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-3" onSubmit={f.handleSubmit((d) => sim.mutate(d as z.output<typeof esquemaSim>))} noValidate>
              <Campo id="sexo" rotulo="Sexo (regras constitucionais)" obrigatorio>
                <Select id="sexo" {...f.register("sexo")}><option value="feminino">Feminino</option><option value="masculino">Masculino</option></Select>
              </Campo>
              <Campo id="categoria" rotulo="Categoria" obrigatorio>
                <Select id="categoria" {...f.register("categoria_servidor")}>
                  <option value="geral">Servidor em geral</option><option value="professor">Professor(a)</option><option value="policial">Policial</option>
                  <option value="agentes_nocivos">Exposição a agentes nocivos</option><option value="pessoa_com_deficiencia">Pessoa com deficiência</option>
                </Select>
              </Campo>
              <Campo id="nasc" rotulo="Data de nascimento" obrigatorio erro={e.data_nascimento?.message}>
                <Input id="nasc" type="date" {...f.register("data_nascimento")} aria-invalid={!!e.data_nascimento} />
              </Campo>
              <Campo id="ingresso" rotulo="Ingresso no serviço público" obrigatorio erro={e.data_ingresso_servico_publico?.message}>
                <Input id="ingresso" type="date" {...f.register("data_ingresso_servico_publico")} aria-invalid={!!e.data_ingresso_servico_publico} />
              </Campo>
              <div className="grid grid-cols-3 gap-2">
                <Campo id="tc" rotulo="Contribuição (anos)" obrigatorio erro={e.tempo_contribuicao_anos?.message}>
                  <Input id="tc" type="number" step="0.1" {...f.register("tempo_contribuicao_anos")} />
                </Campo>
                <Campo id="tsp" rotulo="Serviço público" obrigatorio erro={e.tempo_servico_publico_anos?.message}>
                  <Input id="tsp" type="number" step="0.1" {...f.register("tempo_servico_publico_anos")} />
                </Campo>
                <Campo id="tcargo" rotulo="No cargo" obrigatorio erro={e.tempo_cargo_anos?.message}>
                  <Input id="tcargo" type="number" step="0.1" {...f.register("tempo_cargo_anos")} />
                </Campo>
              </div>
              <Campo id="tc2020" rotulo="Contribuição em 21/08/2020 (anos)" ajuda="Opcional; usado no cálculo do pedágio. Se vazio, é estimado e a premissa é registrada.">
                <Input id="tc2020" type="number" step="0.1" {...f.register("tempo_contribuicao_em_21_08_2020_anos")} />
              </Campo>
              <Button type="submit" variante="destaque" carregando={sim.isPending}>Simular</Button>
              {sim.isError && <Alerta tipo="erro">{mensagemErro(sim.error)}</Alerta>}
            </form>
          </CardContent>
        </Card>
        <div className="space-y-4 lg:col-span-3" aria-live="polite">
          {!r && <Vazio titulo="Preencha os dados para ver a simulação.">O resultado mostra cada requisito, o valor exigido, o informado e a página da Cartilha.</Vazio>}
          {r && (
            <>
              <Alerta tipo={r.situacao === "concluida" ? "info" : "aviso"} titulo={r.situacao === "concluida" ? `Regras avaliadas: ${r.grupo_regras.replaceAll("_", " ")}` : "Simulação não concluída"}>
                {r.aviso}
              </Alerta>
              {r.regras.map((g) => (
                <Card key={g.codigo}>
                  <CardHeader>
                    <CardTitle className="flex flex-wrap items-center gap-2 text-base">{g.nome} <Atende v={g.atende} /></CardTitle>
                    <CardDescription>{g.fundamento}{g.projecao_data && ` · projeção estimada: ${new Date(`${g.projecao_data}T12:00:00`).toLocaleDateString("pt-BR")}`}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Tabela legenda={`Requisitos — ${g.nome}`}>
                      <thead><tr><Th>Requisito</Th><Th>Exigido</Th><Th>Informado</Th><Th>Resultado</Th><Th>Fonte</Th></tr></thead>
                      <tbody>
                        {g.requisitos.map((q) => (
                          <tr key={q.nome}><Td>{q.nome}</Td><Td>{q.exigido}</Td><Td>{q.informado}</Td><Td><Atende v={q.atende} />{q.observacao && <p className="mt-1 text-xs">{q.observacao}</p>}</Td><Td>Cartilha, p. {q.pagina}</Td></tr>
                        ))}
                      </tbody>
                    </Tabela>
                    {g.observacoes.map((o) => <p key={o} className="mt-2 text-xs text-mt-suave">{o}</p>)}
                  </CardContent>
                </Card>
              ))}
              <Card>
                <CardContent className="space-y-2 pt-5 text-sm">
                  <p><strong>Premissas:</strong></p><ul className="list-disc pl-5">{r.premissas.map((p) => <li key={p}>{p}</li>)}</ul>
                  <p><strong>Limitações:</strong></p><ul className="list-disc pl-5">{r.limitacoes.map((p) => <li key={p}>{p}</li>)}</ul>
                  <p className="text-xs text-mt-suave">Fonte: {r.fonte.titulo} · regras {r.versao_regras} · referência {r.data_referencia}</p>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>
    </Pagina>
  );
}

// ------------------------------------------------------------------ institucionais
const FAQ = [
  { p: "O TchapIA decide meu pedido?", r: "Não. O TchapIA organiza informações e prepara uma minuta. Toda resposta sobre um caso individual só é liberada após aprovação de um servidor revisor, com registro na auditoria." },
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
          <details key={f.p} className="bg-white">
            <summary className="cursor-pointer bg-mt-verde px-4 py-3 font-bold text-mt-noite">{f.p}</summary>
            <p className="px-4 py-3 text-sm text-mt-texto">{f.r}</p>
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
