import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileDown, Play, Plus, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/auth/AuthContext";
import { ROTULOS_SITUACAO } from "@/components/dominio";
import { TituloPainel } from "@/components/layout";
import {
  Alerta,
  Badge,
  Button,
  Campo,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Carregando,
  Dialog,
  DialogContent,
  DialogTrigger,
  Input,
  Paginacao,
  Select,
  Tabela,
  Td,
  Textarea,
  Th,
  Vazio,
} from "@/components/ui";
import { api, baixar, mensagemErro } from "@/lib/api";
import { diffLinhas } from "@/lib/diff";
import type { DocumentoAcervo, Relatorio, Servico, Usuario } from "@/lib/tipos";
import { cn, dataHora, numero, percentual } from "@/lib/utils";

// Paleta categórica validada (scripts/validate_palette.js da skill dataviz: lightness, croma, CVD, contraste).
// Cor segue a entidade: azul = recebidas/correções, verde = respondidas/aprovadas, laranja = reprovadas.
export const COR = { azul: "#3B5BB5", verde: "#2A9F82", laranja: "#C2410C", grade: "#E3E8F3", eixo: "#4A5578" };
// Pizza por situação: cor FIXA por situação (a cor segue a entidade, nunca a posição). Paleta validada com
// validate_palette.js --pairs all (5 cores); avisos de CVD/contraste compensados por rótulo direto, gap branco e tabela.
const COR_SITUACAO: Record<string, string> = {
  RESPONDIDA: "#2A9F82",
  AGUARDANDO_REVISAO: "#3B5BB5",
  AGUARDANDO_COMPLEMENTACAO: "#F2A600",
  REPROVADA: "#C2410C",
  EM_CORRECAO: "#EE7FAC",
};
const COR_OUTRAS = "#9AA3B2"; // neutro para a fatia "Outras situações"

interface Fatia { chave: string; nome: string; valor: number; cor: string }

function fatiasSituacao(linhas: Linhas): Fatia[] {
  const fatias: Fatia[] = [];
  let outras = 0;
  for (const l of linhas) {
    const chave = String(l.situacao ?? "");
    const valor = Number(l.valor ?? 0);
    if (!valor) continue;
    const cor = COR_SITUACAO[chave];
    if (cor) fatias.push({ chave, nome: String(l.nome ?? ROTULOS_SITUACAO[chave] ?? chave), valor, cor });
    else outras += valor;
  }
  fatias.sort((a, b) => b.valor - a.valor);
  if (outras) fatias.push({ chave: "OUTRAS", nome: "Outras situações", valor: outras, cor: COR_OUTRAS });
  return fatias;
}

function PizzaSituacao({ linhas }: { linhas: Linhas }) {
  const fatias = fatiasSituacao(linhas);
  const total = fatias.reduce((a, f) => a + f.valor, 0);
  if (!total) return <Vazio titulo="Sem dados no filtro." />;
  const pct = (v: number) => `${Math.round((v / total) * 100)}%`;
  return (
    <ResponsiveContainer>
      <PieChart margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
        <Pie
          data={fatias}
          dataKey="valor"
          nameKey="nome"
          cx="50%"
          cy="46%"
          outerRadius="62%"
          startAngle={90}
          endAngle={-270}
          stroke="#fff"
          strokeWidth={2}
          isAnimationActive={false}
          labelLine={{ stroke: COR.eixo, strokeWidth: 1 }}
          label={({ x, y, value, textAnchor }) => (
            <text x={x} y={y} textAnchor={textAnchor} dominantBaseline="central" fontSize={12} fontWeight={700} fill="#1b2340">
              {pct(Number(value))}
            </text>
          )}
        >
          {fatias.map((f) => <Cell key={f.chave} fill={f.cor} />)}
        </Pie>
        <Tooltip {...dica} formatter={(v, n) => [`${numero(Number(v))} (${pct(Number(v))})`, String(n)]} />
        <Legend
          wrapperStyle={{ fontSize: 12 }}
          iconType="circle"
          formatter={(nome, item) => (
            <span style={{ color: "#1b2340" }}>{String(nome)} ({pct(Number((item.payload as { valor?: number } | undefined)?.valor ?? 0))})</span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

const SERVICOS_COD = ["MTP01", "MTP02", "MTP03", "MTP04", "MTP05", "MTP06", "MTP07", "MTP08", "MTP09", "MTP10"];

// ------------------------------------------------------------------ dashboard
interface Painel {
  indicadores: Record<string, number | null>;
  metadados: { versao_formulas: string; formulas: Record<string, string>; gerado_em?: string; hash_dados?: string; [k: string]: unknown };
}
type Linhas = Record<string, unknown>[];

const KPIS: { k: string; r: string; tipo?: "pct" | "h" }[] = [
  { k: "total_solicitacoes", r: "Solicitações" },
  { k: "recebidas", r: "Recebidas" },
  { k: "em_processamento", r: "Em processamento" },
  { k: "aguardando_revisao", r: "Aguardando revisão" },
  { k: "com_pendencias", r: "Com pendências" },
  { k: "respondidas", r: "Respondidas" },
  { k: "minutas_aprovadas", r: "Minutas aprovadas" },
  { k: "minutas_reprovadas", r: "Minutas reprovadas" },
  { k: "correcoes_solicitadas", r: "Correções solicitadas" },
  { k: "taxa_aprovacao", r: "Taxa de aprovação", tipo: "pct" },
  { k: "taxa_pendencias", r: "Taxa de pendências", tipo: "pct" },
  { k: "taxa_evidencia_insuficiente", r: "Evidência insuficiente", tipo: "pct" },
  { k: "tempo_medio_processamento_h", r: "Tempo médio de processamento", tipo: "h" },
  { k: "tempo_medio_revisao_h", r: "Tempo médio até a revisão", tipo: "h" },
  { k: "possiveis_duplicidades", r: "Possíveis duplicidades" },
  { k: "documentos_rejeitados", r: "Documentos rejeitados" },
];

function fmtKpi(v: number | null | undefined, tipo?: "pct" | "h") {
  if (tipo === "pct") return percentual(v);
  if (tipo === "h") return v == null ? "—" : `${numero(v, 2)} h`;
  return numero(v);
}

export function GraficoCard({ titulo, descricao, children, tabela }: { titulo: string; descricao: string; children: ReactNode; tabela: ReactNode }) {
  const [verTabela, setVerTabela] = useState(false);
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div><CardTitle className="text-base">{titulo}</CardTitle><CardDescription>{descricao}</CardDescription></div>
        <Button variante="fantasma" tamanho="p" className="shrink-0 whitespace-nowrap" onClick={() => setVerTabela(!verTabela)} aria-pressed={verTabela}>{verTabela ? "Ver gráfico" : "Ver tabela"}</Button>
      </CardHeader>
      <CardContent>{verTabela ? tabela : <div className="h-64" role="img" aria-label={`${titulo}. Use "Ver tabela" para os valores.`}>{children}</div>}</CardContent>
    </Card>
  );
}

export function TabelaSimples({ legenda, linhas, colunas }: { legenda: string; linhas: Linhas; colunas: { k: string; r: string; f?: (v: unknown) => string }[] }) {
  if (!linhas.length) return <Vazio titulo="Sem dados no filtro." />;
  return (
    <Tabela legenda={legenda}>
      <thead><tr>{colunas.map((c) => <Th key={c.k}>{c.r}</Th>)}</tr></thead>
      <tbody>{linhas.map((l, i) => <tr key={i}>{colunas.map((c) => <Td key={c.k}>{c.f ? c.f(l[c.k]) : String(l[c.k] ?? "—")}</Td>)}</tr>)}</tbody>
    </Tabela>
  );
}

export const eixo = { tick: { fill: COR.eixo, fontSize: 11 }, stroke: COR.grade };
export const dica = { contentStyle: { borderRadius: 8, borderColor: "#d7deee", fontSize: 12 }, cursor: { fill: "#1d357f10" } };

export function Dashboard() {
  const [params, setParams] = useSearchParams();
  const filtro = new URLSearchParams();
  ["inicio", "fim", "categoria", "situacao"].forEach((k) => params.get(k) && filtro.set(k, params.get(k)!));
  const qs = filtro.toString();
  const ind = useQuery({ queryKey: ["dash-ind", qs], queryFn: () => api<Painel>(`/dashboard/indicadores?${qs}`) });
  const ser = useQuery({ queryKey: ["dash-ser", qs], queryFn: () => api<Record<string, Linhas>>(`/dashboard/series?${qs}`) });
  const tab = useQuery({ queryKey: ["dash-tab", qs], queryFn: () => api<Record<string, Linhas>>(`/dashboard/tabelas?${qs}`) });
  const mudar = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p);
  };
  const erro = ind.error ?? ser.error ?? tab.error;
  const s = ser.data;
  const t = tab.data;
  const h = (v: unknown) => (v == null ? "—" : `${numero(Number(v), 2)} h`);
  return (
    <>
      <TituloPainel
        titulo="Dashboard gerencial"
        descricao="Indicadores calculados por SQL determinístico sobre os dados reais da aplicação (sem IA)."
        acoes={
          <div className="flex gap-2">
            <Button variante="contorno" onClick={() => void baixar(`/dashboard/exportar?formato=csv&${qs}`, "mtprev_indicadores.csv")}><Download className="h-4 w-4" aria-hidden /> CSV</Button>
            <Button variante="contorno" onClick={() => void baixar(`/dashboard/exportar?formato=xlsx&${qs}`, "mtprev_indicadores.xlsx")}><Download className="h-4 w-4" aria-hidden /> XLSX</Button>
            <Button asChild variante="destaque"><Link to="/painel/relatorios">Relatório (PDF)</Link></Button>
          </div>
        }
      />
      <div className="mb-5 grid gap-3 rounded-xl border border-mt-borda bg-white p-4 sm:grid-cols-2 lg:grid-cols-5" role="search" aria-label="Filtros do dashboard">
        <Campo id="d-ini" rotulo="Início"><Input id="d-ini" type="date" value={params.get("inicio") ?? ""} onChange={(e) => mudar("inicio", e.target.value)} /></Campo>
        <Campo id="d-fim" rotulo="Fim"><Input id="d-fim" type="date" value={params.get("fim") ?? ""} onChange={(e) => mudar("fim", e.target.value)} /></Campo>
        <Campo id="d-cat" rotulo="Categoria (serviço)">
          <Select id="d-cat" value={params.get("categoria") ?? ""} onChange={(e) => mudar("categoria", e.target.value)}>
            <option value="">Todas</option>{SERVICOS_COD.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Campo>
        <Campo id="d-sit" rotulo="Situação">
          <Select id="d-sit" value={params.get("situacao") ?? ""} onChange={(e) => mudar("situacao", e.target.value)}>
            <option value="">Todas</option>{Object.entries(ROTULOS_SITUACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Campo>
        <div className="flex items-end"><Button variante="fantasma" onClick={() => setParams({})}>Limpar filtros</Button></div>
      </div>
      {erro && <Alerta tipo="erro" className="mb-4">{mensagemErro(erro)}</Alerta>}
      {ind.isLoading && <Carregando />}
      {ind.data && (
        <section aria-label="Indicadores" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {KPIS.map((k) => (
            <div key={k.k} className="rounded-xl border border-mt-borda bg-white p-4" title={ind.data.metadados.formulas[k.k]}>
              <p className="text-xs font-semibold text-mt-suave">{k.r}</p>
              <p className="mt-1 text-2xl font-extrabold text-mt-azul">{fmtKpi(ind.data.indicadores[k.k], k.tipo)}</p>
              <p className="mt-1 line-clamp-2 text-[11px] text-mt-suave">{ind.data.metadados.formulas[k.k]}</p>
            </div>
          ))}
        </section>
      )}
      {s && t && (
        <div className="grid gap-5 lg:grid-cols-2">
          <GraficoCard titulo="Evolução temporal" descricao="Solicitações recebidas e respondidas por dia" tabela={<TabelaSimples legenda="Evolução temporal" linhas={s.evolucao_temporal ?? []} colunas={[{ k: "data", r: "Data" }, { k: "recebidas", r: "Recebidas" }, { k: "respondidas", r: "Respondidas" }]} />}>
            <ResponsiveContainer>
              <LineChart data={s.evolucao_temporal} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="data" {...eixo} />
                <YAxis allowDecimals={false} {...eixo} />
                <Tooltip {...dica} cursor={{ stroke: COR.eixo, strokeDasharray: "3 3" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="recebidas" name="Recebidas" stroke={COR.azul} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }} />
                <Line type="monotone" dataKey="respondidas" name="Respondidas" stroke={COR.verde} strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6, stroke: "#fff", strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </GraficoCard>
          <GraficoCard titulo="Distribuição por serviço" descricao="Quantidade de solicitações por categoria" tabela={<TabelaSimples legenda="Por serviço" linhas={t.por_servico ?? []} colunas={[{ k: "codigo", r: "Código" }, { k: "servico", r: "Serviço" }, { k: "quantidade", r: "Qtd." }, { k: "percentual", r: "%" }]} />}>
            <ResponsiveContainer>
              <BarChart data={s.distribuicao_servico} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="codigo" {...eixo} />
                <YAxis allowDecimals={false} {...eixo} />
                <Tooltip {...dica} labelFormatter={(_, p) => String(p?.[0]?.payload?.nome ?? "")} />
                <Bar dataKey="valor" name="Solicitações" fill={COR.azul} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </GraficoCard>
          <GraficoCard titulo="Distribuição por situação" descricao="Participação de cada situação no total de solicitações do filtro" tabela={<TabelaSimples legenda="Por situação" linhas={t.por_situacao ?? []} colunas={[{ k: "rotulo", r: "Situação" }, { k: "quantidade", r: "Qtd." }, { k: "percentual", r: "%" }]} />}>
            <PizzaSituacao linhas={s.distribuicao_situacao ?? []} />
          </GraficoCard>
          <GraficoCard titulo="Decisões de revisão" descricao="Aprovações, reprovações e correções por serviço" tabela={<TabelaSimples legenda="Aprovações e reprovações" linhas={t.aprovacoes_reprovacoes ?? []} colunas={[{ k: "codigo", r: "Código" }, { k: "servico", r: "Serviço" }, { k: "aprovadas", r: "Aprovadas" }, { k: "reprovadas", r: "Reprovadas" }, { k: "correcoes", r: "Correções" }, { k: "taxa_aprovacao", r: "Taxa", f: (v) => percentual(v as number | null) }]} />}>
            <ResponsiveContainer>
              <BarChart data={s.aprovacoes_reprovacoes} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="codigo" {...eixo} />
                <YAxis allowDecimals={false} {...eixo} />
                <Tooltip {...dica} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="aprovadas" name="Aprovadas" stackId="d" fill={COR.verde} stroke="#fff" strokeWidth={2} />
                <Bar dataKey="correcoes" name="Correções" stackId="d" fill={COR.azul} stroke="#fff" strokeWidth={2} />
                <Bar dataKey="reprovadas" name="Reprovadas" stackId="d" fill={COR.laranja} stroke="#fff" strokeWidth={2} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </GraficoCard>
          <GraficoCard titulo="Tempo médio por serviço" descricao="Horas entre o registro e a conclusão do processamento" tabela={<TabelaSimples legenda="Tempos por categoria" linhas={t.tempos_por_categoria ?? []} colunas={[{ k: "codigo", r: "Código" }, { k: "servico", r: "Serviço" }, { k: "concluidas", r: "Concluídas" }, { k: "media_h", r: "Média", f: h }, { k: "min_h", r: "Mín.", f: h }, { k: "max_h", r: "Máx.", f: h }, { k: "media_ate_resposta_h", r: "Até a resposta", f: h }]} />}>
            <ResponsiveContainer>
              <BarChart data={s.tempo_medio_servico} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap="25%">
                <CartesianGrid stroke={COR.grade} vertical={false} />
                <XAxis dataKey="codigo" {...eixo} />
                <YAxis {...eixo} />
                <Tooltip {...dica} formatter={(v) => `${numero(Number(v), 2)} h`} labelFormatter={(_, p) => String(p?.[0]?.payload?.nome ?? "")} />
                <Bar dataKey="media_h" name="Tempo médio (h)" fill={COR.azul} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </GraficoCard>
          <Card>
            <CardHeader><CardTitle className="text-base">Pendências documentais</CardTitle><CardDescription>Pendências mais frequentes</CardDescription></CardHeader>
            <CardContent><TabelaSimples legenda="Pendências documentais" linhas={t.pendencias_documentais ?? []} colunas={[{ k: "descricao", r: "Pendência" }, { k: "abertas", r: "Abertas" }, { k: "total", r: "Total" }]} /></CardContent>
          </Card>
        </div>
      )}
      {ind.data && <p className="mt-4 text-xs text-mt-suave">Fórmulas versão {ind.data.metadados.versao_formulas}. Passe o mouse sobre um indicador para ver a fórmula.</p>}
    </>
  );
}

// ------------------------------------------------------------------ relatórios
const TOM_REL: Record<string, "verde" | "vermelho" | "amarelo" | "roxo"> = { aprovado: "verde", reprovado: "vermelho", em_correcao: "amarelo", aguardando_revisao: "roxo" };

export function Relatorios() {
  const { pode } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [situacao, setSituacao] = useState("");
  const q = useQuery({ queryKey: ["relatorios", situacao], queryFn: () => api<Relatorio[]>(`/relatorios${situacao ? `?situacao=${situacao}` : ""}`) });
  const [form, setForm] = useState({ titulo: "", inicio: "", fim: "", categoria: "", situacao: "" });
  const criar = useMutation({
    mutationFn: () => api<Relatorio>("/relatorios", { method: "POST", json: Object.fromEntries(Object.entries(form).filter(([, v]) => v)) }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["relatorios"] });
      nav(`/painel/relatorios/${r.id}`);
    },
  });
  return (
    <>
      <TituloPainel
        titulo="Relatórios gerenciais"
        descricao="Minutas redigidas sobre um snapshot congelado dos indicadores; publicação somente após revisão independente."
        acoes={pode("relatorio:solicitar") && (
          <Dialog>
            <DialogTrigger asChild><Button variante="destaque"><Plus className="h-4 w-4" aria-hidden /> Novo relatório</Button></DialogTrigger>
            <DialogContent titulo="Gerar relatório sob demanda" descricao="Os números são congelados no momento da geração.">
              <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); criar.mutate(); }}>
                <Campo id="r-tit" rotulo="Título"><Input id="r-tit" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} maxLength={200} /></Campo>
                <div className="grid grid-cols-2 gap-2">
                  <Campo id="r-ini" rotulo="Início"><Input id="r-ini" type="date" value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} /></Campo>
                  <Campo id="r-fim" rotulo="Fim"><Input id="r-fim" type="date" value={form.fim} onChange={(e) => setForm({ ...form, fim: e.target.value })} /></Campo>
                </div>
                <Campo id="r-cat" rotulo="Categoria"><Select id="r-cat" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}><option value="">Todas</option>{SERVICOS_COD.map((c) => <option key={c}>{c}</option>)}</Select></Campo>
                {criar.isError && <Alerta tipo="erro">{mensagemErro(criar.error)}</Alerta>}
                <Button type="submit" carregando={criar.isPending}>Gerar minuta</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      />
      <div className="mb-4 max-w-xs">
        <Campo id="rel-sit" rotulo="Situação">
          <Select id="rel-sit" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
            <option value="">Todas</option><option value="aguardando_revisao">Aguardando revisão</option><option value="em_correcao">Em correção</option><option value="aprovado">Aprovado</option><option value="reprovado">Reprovado</option>
          </Select>
        </Campo>
      </div>
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && !q.data.length && <Vazio titulo="Nenhum relatório." />}
      {!!q.data?.length && (
        <Tabela legenda="Relatórios">
          <thead><tr><Th>Título</Th><Th>Versão</Th><Th>Situação</Th><Th>Período</Th><Th>Criado em</Th></tr></thead>
          <tbody>
            {q.data.map((r) => (
              <tr key={r.id}>
                <Td><Link to={`/painel/relatorios/${r.id}`} className="font-semibold text-mt-azul underline">{r.titulo}</Link></Td>
                <Td>v{r.versao}</Td>
                <Td><Badge tom={TOM_REL[r.situacao] ?? "neutro"}>{r.situacao.replaceAll("_", " ")}</Badge></Td>
                <Td>{r.periodo_inicio ?? "início"} → {r.periodo_fim ?? "hoje"}</Td>
                <Td>{dataHora(r.criado_em)}</Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </>
  );
}

interface RelatorioDet {
  relatorio: Relatorio;
  snapshot: { id: string; hash: string; versao_dados: string; versao_formulas: string; criado_em: string; dados: Record<string, unknown> };
  revisoes: { decisao: string; justificativa: string; versao: number; revisor_id: string; criado_em: string }[];
  numeros_fora_do_snapshot: string[];
}

export function RelatorioDetalhe() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { pode, usuario } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["relatorio", id], queryFn: () => api<RelatorioDet>(`/relatorios/${id}`) });
  const versoes = useQuery({ queryKey: ["relatorio-versoes", id], queryFn: () => api<Relatorio[]>(`/relatorios/${id}/versoes`) });
  const [just, setJust] = useState("");
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [comparar, setComparar] = useState("");
  const rev = useMutation({
    mutationFn: (decisao: string) => api<Relatorio>(`/relatorios/${id}/revisoes`, { method: "POST", json: { decisao, justificativa: just, versao: q.data!.relatorio.versao, texto_editado: decisao === "editar" ? texto : null } }),
    onSuccess: (r) => {
      setJust("");
      setEditando(false);
      void qc.invalidateQueries({ queryKey: ["relatorio"] });
      void qc.invalidateQueries({ queryKey: ["relatorios"] });
      if (r.id !== id) nav(`/painel/relatorios/${r.id}`);
    },
  });
  if (q.isLoading) return <Carregando />;
  if (q.isError || !q.data) return <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>;
  const { relatorio: r, snapshot, revisoes, numeros_fora_do_snapshot } = q.data;
  const ehUltima = !versoes.data || Math.max(...versoes.data.map((v) => v.versao)) === r.versao;
  const podeRevisar = pode("relatorio:revisar") && ["aguardando_revisao", "em_correcao"].includes(r.situacao) && ehUltima;
  const autor = usuario?.id === r.solicitado_por_id || usuario?.id === r.editado_por_id;
  const base = versoes.data?.find((v) => v.id === comparar);
  return (
    <>
      <TituloPainel
        titulo={r.titulo}
        descricao={<span className="flex flex-wrap items-center gap-2">v{r.versao} <Badge tom={TOM_REL[r.situacao] ?? "neutro"}>{r.situacao.replaceAll("_", " ")}</Badge> modelo: {r.modelo}</span>}
        acoes={r.situacao === "aprovado" && <Button variante="destaque" onClick={() => void baixar(`/relatorios/${r.id}/download`, `relatorio_v${r.versao}.pdf`)}><FileDown className="h-4 w-4" aria-hidden /> Baixar PDF</Button>}
      />
      {numeros_fora_do_snapshot.length > 0 && <Alerta tipo="erro" className="mb-4" titulo="Números fora do snapshot">{numeros_fora_do_snapshot.join(", ")} — revise antes de aprovar.</Alerta>}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          {versoes.data && versoes.data.length > 1 && (
            <label className="flex items-center gap-2 text-sm">Comparar com
              <Select className="h-8 w-32" value={comparar} onChange={(e) => setComparar(e.target.value)}>
                <option value="">—</option>
                {versoes.data.filter((v) => v.id !== r.id).map((v) => <option key={v.id} value={v.id}>v{v.versao}</option>)}
              </Select>
            </label>
          )}
          {editando ? (
            <Textarea aria-label="Texto do relatório" value={texto} onChange={(e) => setTexto(e.target.value)} className="min-h-[28rem] font-mono text-xs" />
          ) : base ? (
            <pre className="max-h-[36rem] overflow-auto rounded-md border border-mt-borda bg-white p-3 text-xs">
              {diffLinhas(base.texto, r.texto).map((l, i) => <div key={i} className={cn(l.tipo === "adicionada" && "bg-emerald-100", l.tipo === "removida" && "bg-red-100 line-through")}>{l.tipo === "adicionada" ? "+ " : l.tipo === "removida" ? "- " : "  "}{l.texto}</div>)}
            </pre>
          ) : (
            <div className="whitespace-pre-line rounded-md border border-mt-borda bg-white p-5 text-sm leading-relaxed">{r.texto}</div>
          )}
          <Alerta tipo="aviso" titulo="Limitações">{r.limitacoes}</Alerta>
        </div>
        <div className="space-y-4">
          {podeRevisar && (
            <Card className="border-mt-azul">
              <CardHeader><CardTitle>Revisão independente</CardTitle>{autor && <CardDescription>Você solicitou ou editou esta versão: pode editar ou devolver, mas não aprovar.</CardDescription>}</CardHeader>
              <CardContent className="grid gap-3">
                <Campo id="rel-just" rotulo="Justificativa" obrigatorio><Textarea id="rel-just" value={just} onChange={(e) => setJust(e.target.value)} /></Campo>
                {rev.isError && <Alerta tipo="erro">{mensagemErro(rev.error)}</Alerta>}
                <div className="flex flex-wrap gap-2">
                  <Button variante="destaque" disabled={just.trim().length < 5 || autor} onClick={() => rev.mutate("aprovar")} carregando={rev.isPending && rev.variables === "aprovar"}>Aprovar</Button>
                  {editando ? (
                    <Button disabled={just.trim().length < 5} onClick={() => rev.mutate("editar")}>Salvar nova versão</Button>
                  ) : (
                    <Button variante="contorno" onClick={() => { setTexto(r.texto); setEditando(true); }}>Editar</Button>
                  )}
                  <Button variante="contorno" disabled={just.trim().length < 5} onClick={() => rev.mutate("solicitar_correcao")}>Solicitar correção</Button>
                  <Button variante="perigo" disabled={just.trim().length < 5} onClick={() => rev.mutate("reprovar")}>Reprovar</Button>
                </div>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Snapshot dos indicadores</CardTitle><CardDescription>Congelado em {dataHora(snapshot.criado_em)}</CardDescription></CardHeader>
            <CardContent className="space-y-1 text-xs">
              <p>Hash: <code className="break-all">{snapshot.hash}</code></p>
              <p>Dados: {snapshot.versao_dados} · Fórmulas: {snapshot.versao_formulas}</p>
              <details><summary className="cursor-pointer text-mt-azul">Ver dados congelados</summary><pre className="mt-2 max-h-72 overflow-auto">{JSON.stringify(snapshot.dados, null, 2)}</pre></details>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Revisões</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {revisoes.length ? revisoes.map((x) => <p key={x.criado_em}>{dataHora(x.criado_em)} · v{x.versao} · <strong>{x.decisao}</strong>: {x.justificativa}</p>) : <p className="text-mt-suave">Nenhuma revisão ainda.</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ acervo
interface ListaAcervo { itens: DocumentoAcervo[]; total: number; pagina: number; tamanho: number; resumo: { por_status: Record<string, number>; chunks: number } }
interface Busca { suficiente: boolean; cobertura_termos: number; motivo: string | null; modo: string; modelo_embeddings: string; evidencias: { identificador: string; titulo: string; pagina: number | null; trecho: string; pontuacao: number; situacao_vigencia: string; url: string | null }[] }

export function Acervo() {
  const { pode } = useAuth();
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [status, setStatus] = useState("");
  const [pagina, setPagina] = useState(1);
  const [consulta, setConsulta] = useState("");
  const [historico, setHistorico] = useState(false);
  const gerenciar = pode("acervo:gerenciar");
  const q = useQuery({ queryKey: ["acervo", busca, status, pagina], queryFn: () => api<ListaAcervo>(`/acervo/documentos?pagina=${pagina}&tamanho=20${busca ? `&busca=${encodeURIComponent(busca)}` : ""}${status ? `&status=${status}` : ""}`) });
  const teste = useMutation({ mutationFn: () => api<Busca>(`/acervo/busca?q=${encodeURIComponent(consulta)}&historico=${historico}`) });
  const acao = useMutation({
    mutationFn: ({ doc, tipo }: { doc: DocumentoAcervo; tipo: "autorizar" | "indexar" | "desativar" }) =>
      tipo === "autorizar" ? api(`/acervo/documentos/${doc.id}`, { method: "PATCH", json: { status_autorizacao: "autorizado" } })
        : tipo === "indexar" ? api(`/acervo/documentos/${doc.id}/indexar`, { method: "POST" })
        : api(`/acervo/documentos/${doc.id}/desativar`, { method: "POST", json: { motivo: "Desativado pelo administrador no painel." } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["acervo"] }),
  });
  const [novo, setNovo] = useState({ identificador: "", titulo: "", tipo_documental: "orientacao", formato: "txt", url: "", texto: "" });
  const cadastrar = useMutation({ mutationFn: () => api("/acervo/documentos", { method: "POST", json: novo }), onSuccess: () => qc.invalidateQueries({ queryKey: ["acervo"] }) });
  return (
    <>
      <TituloPainel titulo="Acervo institucional (RAG)" descricao="Fontes públicas do portal MTPrev importadas de dados/ — somente documentos autorizados, vigentes e sem dados pessoais são recuperados." />
      {q.data && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          {Object.entries(q.data.resumo.por_status).map(([k, v]) => <Badge key={k} tom={k === "autorizado" ? "verde" : k === "nao_autorizado" ? "vermelho" : "amarelo"}>{k}: {v}</Badge>)}
          <Badge tom="azul">trechos indexados: {q.data.resumo.chunks}</Badge>
        </div>
      )}
      <Card className="mb-5">
        <CardHeader><CardTitle className="text-base">Testar recuperação</CardTitle><CardDescription>Mostra os trechos que o TchapIA usaria, com a pontuação da busca híbrida.</CardDescription></CardHeader>
        <CardContent>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (consulta.trim().length >= 3) teste.mutate(); }}>
            <div className="min-w-64 flex-1"><Campo id="q-rag" rotulo="Pergunta"><Input id="q-rag" value={consulta} onChange={(e) => setConsulta(e.target.value)} /></Campo></div>
            <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={historico} onChange={(e) => setHistorico(e.target.checked)} /> incluir versões históricas</label>
            <Button type="submit" carregando={teste.isPending}><Play className="h-4 w-4" aria-hidden /> Buscar</Button>
          </form>
          {teste.data && (
            <div className="mt-4 space-y-2 text-sm">
              <p>Suficiente: <Badge tom={teste.data.suficiente ? "verde" : "vermelho"}>{teste.data.suficiente ? "sim" : "não"}</Badge> · cobertura de termos {percentual(teste.data.cobertura_termos)} · {teste.data.modelo_embeddings} {teste.data.motivo && `· ${teste.data.motivo}`}</p>
              {teste.data.evidencias.map((e, i) => (
                <div key={i} className="rounded border border-mt-borda bg-white p-3">
                  <p className="font-semibold text-mt-azul">{e.titulo} {e.pagina && `· p. ${e.pagina}`} <Badge>{e.situacao_vigencia}</Badge> <span className="text-xs font-normal text-mt-suave">RRF {e.pontuacao.toFixed(4)}</span></p>
                  <p className="mt-1 line-clamp-3 text-mt-suave">{e.trecho}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <Campo id="ac-b" rotulo="Buscar"><Input id="ac-b" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} /></Campo>
        <Campo id="ac-s" rotulo="Autorização"><Select id="ac-s" value={status} onChange={(e) => { setStatus(e.target.value); setPagina(1); }}><option value="">Todas</option><option value="autorizado">Autorizado</option><option value="pendente">Pendente</option><option value="nao_autorizado">Não autorizado</option></Select></Campo>
        {gerenciar && (
          <Dialog>
            <DialogTrigger asChild><Button variante="destaque"><Plus className="h-4 w-4" aria-hidden /> Cadastrar fonte</Button></DialogTrigger>
            <DialogContent titulo="Cadastrar fonte institucional" descricao="Entra como 'pendente': precisa ser autorizada antes da indexação.">
              <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); cadastrar.mutate(); }}>
                <Campo id="n-id" rotulo="Identificador" obrigatorio><Input id="n-id" value={novo.identificador} onChange={(e) => setNovo({ ...novo, identificador: e.target.value })} /></Campo>
                <Campo id="n-t" rotulo="Título" obrigatorio><Input id="n-t" value={novo.titulo} onChange={(e) => setNovo({ ...novo, titulo: e.target.value })} /></Campo>
                <Campo id="n-u" rotulo="URL de origem"><Input id="n-u" value={novo.url} onChange={(e) => setNovo({ ...novo, url: e.target.value })} /></Campo>
                <Campo id="n-x" rotulo="Texto" obrigatorio><Textarea id="n-x" value={novo.texto} onChange={(e) => setNovo({ ...novo, texto: e.target.value })} /></Campo>
                {cadastrar.isError && <Alerta tipo="erro">{mensagemErro(cadastrar.error)}</Alerta>}
                {cadastrar.isSuccess && <Alerta tipo="sucesso">Cadastrado como pendente.</Alerta>}
                <Button type="submit" carregando={cadastrar.isPending}>Cadastrar</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>
      {acao.isError && <Alerta tipo="erro" className="mb-3">{mensagemErro(acao.error)}</Alerta>}
      {q.isLoading && <Carregando />}
      {q.data && (
        <>
          <Tabela legenda="Documentos do acervo">
            <thead><tr><Th>Documento</Th><Th>Tipo</Th><Th>Vigência</Th><Th>Autorização</Th><Th>Serviços</Th>{gerenciar && <Th>Ações</Th>}</tr></thead>
            <tbody>
              {q.data.itens.map((d) => (
                <tr key={d.id} className={cn(!d.ativo && "opacity-60")}>
                  <Td>
                    <p className="font-semibold">{d.titulo}</p>
                    <p className="text-xs text-mt-suave">{d.identificador}{d.versao_rotulo && ` · versão ${d.versao_rotulo}`}</p>
                    {d.url && <a href={d.url} target="_blank" rel="noreferrer" className="text-xs text-mt-azul underline">origem</a>}
                    {d.motivo_desativacao && <p className="text-xs text-red-800">{d.motivo_desativacao}</p>}
                  </Td>
                  <Td>{d.tipo_documental.replaceAll("_", " ")}</Td>
                  <Td><Badge tom={d.situacao_vigencia === "vigente" ? "verde" : "amarelo"}>{d.situacao_vigencia}</Badge></Td>
                  <Td><Badge tom={d.status_autorizacao === "autorizado" ? "verde" : d.status_autorizacao === "pendente" ? "amarelo" : "vermelho"}>{d.status_autorizacao}</Badge>{d.contem_dados_pessoais && <Badge tom="vermelho" className="ml-1">dados pessoais</Badge>}</Td>
                  <Td className="text-xs">{d.servicos_relacionados.join(", ") || "—"}</Td>
                  {gerenciar && (
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {d.status_autorizacao === "pendente" && <Button tamanho="p" variante="contorno" onClick={() => acao.mutate({ doc: d, tipo: "autorizar" })}>Autorizar</Button>}
                        {d.status_autorizacao === "autorizado" && d.ativo && <Button tamanho="p" variante="contorno" onClick={() => acao.mutate({ doc: d, tipo: "indexar" })}>Indexar</Button>}
                        {d.ativo && <Button tamanho="p" variante="fantasma" onClick={() => confirm(`Desativar "${d.titulo}"?`) && acao.mutate({ doc: d, tipo: "desativar" })}>Desativar</Button>}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Tabela>
          <Paginacao pagina={pagina} total={q.data.total} tamanho={20} onMudar={setPagina} />
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ agente e operação
interface Monitor {
  resumo: { execucoes: number; falhas: number; taxa_falhas: number | null; latencia_media_ms: number; latencia_p95_ms: number; tokens_entrada: number; tokens_saida: number; custo_estimado_usd: number };
  ferramentas: { ferramenta: string; chamadas: number; falhas: number; latencia_media_ms: number }[];
  tarefas: Record<string, number>;
  ultimas_execucoes: { id: string; protocolo: string | null; tarefa: string; situacao: string; modelo: string; chamadas_ferramentas: number; duracao_ms: number | null; iniciado_em: string; erro: string | null; tentativa: number }[];
  configuracao: Record<string, string | number | null>;
}
interface Especificacao { nome: string; peas: Record<string, string[]>; limites_autonomia: string[]; ferramentas: { nome: string; descricao: string; papeis: string[] }[] }

export function Agente() {
  const qc = useQueryClient();
  const m = useQuery({ queryKey: ["monitor"], queryFn: () => api<Monitor>("/agente/monitoramento"), refetchInterval: 15_000 });
  const e = useQuery({ queryKey: ["especificacao"], queryFn: () => api<Especificacao>("/agente/especificacao") });
  const retomar = useMutation({ mutationFn: () => api<{ retomadas: string[] }>("/admin/tarefas/retomar", { method: "POST" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["monitor"] }) });
  return (
    <>
      <TituloPainel titulo="Agente TchapIA Orchestrator" descricao="Monitoramento de execuções, ferramentas, latência, tokens e custo estimado." acoes={<Button variante="contorno" onClick={() => retomar.mutate()} carregando={retomar.isPending}>Retomar tarefas pendentes</Button>} />
      {retomar.data && <Alerta tipo="sucesso" className="mb-4">{retomar.data.retomadas.length} tarefa(s) reenfileirada(s).</Alerta>}
      {m.isLoading && <Carregando />}
      {m.data && (
        <>
          <section className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Resumo do agente">
            {[
              ["Execuções", numero(m.data.resumo.execucoes)], ["Falhas", `${numero(m.data.resumo.falhas)} (${percentual(m.data.resumo.taxa_falhas)})`],
              ["Latência média", `${numero(m.data.resumo.latencia_media_ms)} ms`], ["Latência p95", `${numero(m.data.resumo.latencia_p95_ms)} ms`],
              ["Tokens de entrada", numero(m.data.resumo.tokens_entrada)], ["Tokens de saída", numero(m.data.resumo.tokens_saida)],
              ["Custo estimado", `US$ ${m.data.resumo.custo_estimado_usd.toFixed(4)}`], ["Fila", Object.entries(m.data.tarefas).map(([k, v]) => `${k}: ${v}`).join(" · ") || "vazia"],
            ].map(([r, v]) => <div key={r} className="rounded-xl border border-mt-borda bg-white p-4"><p className="text-xs font-semibold text-mt-suave">{r}</p><p className="mt-1 text-lg font-extrabold text-mt-azul">{v}</p></div>)}
          </section>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card><CardHeader><CardTitle className="text-base">Configuração ativa</CardTitle></CardHeader><CardContent><dl className="grid grid-cols-2 gap-1 text-sm">{Object.entries(m.data.configuracao).map(([k, v]) => <div key={k} className="contents"><dt className="text-mt-suave">{k}</dt><dd className="font-semibold">{String(v ?? "—")}</dd></div>)}</dl></CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Ferramentas</CardTitle></CardHeader><CardContent><TabelaSimples legenda="Uso das ferramentas" linhas={m.data.ferramentas as unknown as Linhas} colunas={[{ k: "ferramenta", r: "Ferramenta" }, { k: "chamadas", r: "Chamadas" }, { k: "falhas", r: "Falhas" }, { k: "latencia_media_ms", r: "Latência (ms)" }]} /></CardContent></Card>
          </div>
          <h2 className="mb-2 mt-6 text-lg font-bold text-mt-azul">Últimas execuções</h2>
          <Tabela legenda="Últimas execuções do agente">
            <thead><tr><Th>Início</Th><Th>Protocolo</Th><Th>Tarefa</Th><Th>Situação</Th><Th>Ferramentas</Th><Th>Duração</Th><Th>Modelo</Th></tr></thead>
            <tbody>{m.data.ultimas_execucoes.map((x) => (
              <tr key={x.id}><Td>{dataHora(x.iniciado_em)}</Td><Td>{x.protocolo ?? "—"}</Td><Td>{x.tarefa} (t{x.tentativa})</Td><Td><Badge tom={x.situacao === "concluida" ? "verde" : x.situacao === "falha" ? "vermelho" : "azul"}>{x.situacao}</Badge>{x.erro && <p className="text-xs text-red-800">{x.erro}</p>}</Td><Td>{x.chamadas_ferramentas}</Td><Td>{x.duracao_ms != null ? `${numero(x.duracao_ms)} ms` : "—"}</Td><Td className="text-xs">{x.modelo}</Td></tr>
            ))}</tbody>
          </Tabela>
        </>
      )}
      {e.data && (
        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Quadro PEAS — {e.data.nome}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">{Object.entries(e.data.peas).map(([k, v]) => <div key={k}><p className="font-bold capitalize text-mt-azul">{k}</p><ul className="list-disc pl-5">{v.map((i) => <li key={i}>{i}</li>)}</ul></div>)}</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-5 w-5 text-mt-verde-escuro" aria-hidden /> Limites de autonomia</CardTitle></CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1 pl-5 text-sm">{e.data.limites_autonomia.map((l) => <li key={l}>{l}</li>)}</ul>
              <p className="mt-4 font-bold text-mt-azul">{e.data.ferramentas.length} ferramentas registradas</p>
              <ul className="mt-1 space-y-1 text-xs">{e.data.ferramentas.map((f) => <li key={f.nome}><code className="font-semibold">{f.nome}</code> [{f.papeis.join(", ")}] — {f.descricao}</li>)}</ul>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------------ auditoria
interface Evento { seq: number; id: string; ocorrido_em: string; correlation_id: string | null; usuario_id: string | null; perfil: string | null; acao: string; recurso: string; recurso_id: string | null; protocolo: string | null; etapa: string | null; resultado: string; versao_artefato: number | null; detalhes: Record<string, unknown> | null; hash: string }

export function Auditoria() {
  const [params, setParams] = useSearchParams();
  const [pagina, setPagina] = useState(1);
  const acao = params.get("acao") ?? "";
  const protocolo = params.get("protocolo") ?? "";
  const q = useQuery({ queryKey: ["auditoria", acao, protocolo, pagina], queryFn: () => api<{ itens: Evento[]; total: number }>(`/auditoria/eventos?pagina=${pagina}&tamanho=50${acao ? `&acao=${encodeURIComponent(acao)}` : ""}${protocolo ? `&protocolo=${encodeURIComponent(protocolo)}` : ""}`) });
  const integ = useMutation({ mutationFn: () => api<{ integra: boolean; total: number; primeiro_inconsistente?: number | null }>("/auditoria/integridade") });
  const mudar = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p); setPagina(1); };
  return (
    <>
      <TituloPainel titulo="Trilha de auditoria" descricao="Registros somente de inserção, encadeados por hash (alterações e exclusões são bloqueadas no banco)." acoes={<Button variante="contorno" onClick={() => integ.mutate()} carregando={integ.isPending}><ShieldCheck className="h-4 w-4" aria-hidden /> Verificar integridade</Button>} />
      {integ.data && <Alerta tipo={integ.data.integra ? "sucesso" : "erro"} className="mb-4">{integ.data.integra ? `Cadeia íntegra: ${integ.data.total} eventos verificados.` : `Inconsistência a partir do evento ${integ.data.primeiro_inconsistente}.`}</Alerta>}
      <div className="mb-3 flex flex-wrap gap-3">
        <Campo id="au-a" rotulo="Ação (prefixo)"><Input id="au-a" defaultValue={acao} onBlur={(e) => mudar("acao", e.target.value)} placeholder="revisao" /></Campo>
        <Campo id="au-p" rotulo="Protocolo"><Input id="au-p" defaultValue={protocolo} onBlur={(e) => mudar("protocolo", e.target.value)} placeholder="MTP-2026-000001" /></Campo>
      </div>
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && (
        <>
          <Tabela legenda="Eventos de auditoria">
            <thead><tr><Th>#</Th><Th>Quando</Th><Th>Ação</Th><Th>Perfil</Th><Th>Protocolo</Th><Th>Resultado</Th><Th>Detalhes</Th></tr></thead>
            <tbody>{q.data.itens.map((e) => (
              <tr key={e.id}>
                <Td>{e.seq}</Td><Td className="whitespace-nowrap">{dataHora(e.ocorrido_em)}</Td><Td><code className="text-xs">{e.acao}</code>{e.etapa && <p className="text-xs text-mt-suave">{e.etapa}</p>}</Td>
                <Td>{e.perfil ?? (e.usuario_id ? "usuário" : "sistema")}</Td><Td>{e.protocolo ?? "—"}</Td>
                <Td><Badge tom={e.resultado === "sucesso" ? "verde" : e.resultado === "alerta" ? "amarelo" : "vermelho"}>{e.resultado}</Badge></Td>
                <Td><details><summary className="cursor-pointer text-xs text-mt-azul">ver</summary><pre className="max-w-md overflow-auto text-[11px]">{JSON.stringify({ ...e.detalhes, correlation_id: e.correlation_id, hash: e.hash }, null, 2)}</pre></details></Td>
              </tr>
            ))}</tbody>
          </Tabela>
          <Paginacao pagina={pagina} total={q.data.total} tamanho={50} onMudar={setPagina} />
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ usuários
const PERFIS = ["CIDADAO", "ANALISTA", "REVISOR", "GESTOR", "ADMINISTRADOR"];

export function Usuarios() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["usuarios"], queryFn: () => api<Usuario[]>("/admin/usuarios") });
  const [novo, setNovo] = useState({ nome: "", email: "", senha: "", perfil: "ANALISTA" });
  const criar = useMutation({ mutationFn: () => api("/admin/usuarios", { method: "POST", json: { nome: novo.nome, email: novo.email, senha: novo.senha, perfis: [novo.perfil] } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["usuarios"] }) });
  const atualizar = useMutation({ mutationFn: ({ id, corpo }: { id: string; corpo: Record<string, unknown> }) => api(`/admin/usuarios/${id}`, { method: "PATCH", json: corpo }), onSuccess: () => qc.invalidateQueries({ queryKey: ["usuarios"] }) });
  return (
    <>
      <TituloPainel titulo="Usuários e perfis" descricao="O perfil Administrador não pode aprovar decisões individuais nem relatórios (segregação de funções)." acoes={
        <Dialog>
          <DialogTrigger asChild><Button variante="destaque"><Plus className="h-4 w-4" aria-hidden /> Novo usuário</Button></DialogTrigger>
          <DialogContent titulo="Novo usuário interno" descricao="Use dados fictícios.">
            <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); criar.mutate(); }}>
              <Campo id="u-n" rotulo="Nome" obrigatorio><Input id="u-n" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} /></Campo>
              <Campo id="u-e" rotulo="E-mail" obrigatorio><Input id="u-e" type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} /></Campo>
              <Campo id="u-s" rotulo="Senha inicial" obrigatorio ajuda="Mínimo de 10 caracteres com letras e números."><Input id="u-s" type="password" value={novo.senha} onChange={(e) => setNovo({ ...novo, senha: e.target.value })} /></Campo>
              <Campo id="u-p" rotulo="Perfil"><Select id="u-p" value={novo.perfil} onChange={(e) => setNovo({ ...novo, perfil: e.target.value })}>{PERFIS.map((p) => <option key={p}>{p}</option>)}</Select></Campo>
              {criar.isError && <Alerta tipo="erro">{mensagemErro(criar.error)}</Alerta>}
              {criar.isSuccess && <Alerta tipo="sucesso">Usuário criado.</Alerta>}
              <Button type="submit" carregando={criar.isPending}>Criar</Button>
            </form>
          </DialogContent>
        </Dialog>
      } />
      {atualizar.isError && <Alerta tipo="erro" className="mb-3">{mensagemErro(atualizar.error)}</Alerta>}
      {q.isLoading && <Carregando />}
      {q.data && (
        <Tabela legenda="Usuários">
          <thead><tr><Th>Nome</Th><Th>E-mail</Th><Th>Perfil</Th><Th>Situação</Th></tr></thead>
          <tbody>{q.data.map((u) => (
            <tr key={u.id}>
              <Td>{u.nome}</Td><Td>{u.email}</Td>
              <Td><Select aria-label={`Perfil de ${u.nome}`} className="h-8" value={u.perfis[0] ?? ""} onChange={(e) => atualizar.mutate({ id: u.id, corpo: { perfis: [e.target.value] } })}>{PERFIS.map((p) => <option key={p}>{p}</option>)}</Select></Td>
              <Td><Button tamanho="p" variante={u.ativo ? "contorno" : "destaque"} onClick={() => atualizar.mutate({ id: u.id, corpo: { ativo: !u.ativo } })}>{u.ativo ? "Desativar" : "Reativar"}</Button></Td>
            </tr>
          ))}</tbody>
        </Tabela>
      )}
    </>
  );
}

// ------------------------------------------------------------------ serviços, parâmetros e tarefas
interface Parametro { chave: string; valor: { valor: unknown }; descricao: string; atualizado_em: string }
interface Tarefa { id: string; tipo: string; situacao: string; tentativas: number; max_tentativas: number; ultimo_erro: string | null; etapa_atual: string | null; criado_em: string; concluida_em: string | null }

export function Configuracoes() {
  const qc = useQueryClient();
  const servicos = useQuery({ queryKey: ["servicos", ""], queryFn: () => api<Servico[]>("/servicos") });
  const params = useQuery({ queryKey: ["parametros"], queryFn: () => api<Parametro[]>("/admin/parametros") });
  const tarefas = useQuery({ queryKey: ["tarefas"], queryFn: () => api<Tarefa[]>("/admin/tarefas") });
  const disp = useMutation({ mutationFn: ({ c, d }: { c: string; d: string }) => api(`/admin/servicos/${c}`, { method: "PATCH", json: { disponibilidade: d } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["servicos"] }) });
  const [editando, setEditando] = useState<Record<string, string>>({});
  const salvar = useMutation({
    mutationFn: ({ chave, bruto }: { chave: string; bruto: string }) => {
      let valor: unknown = bruto;
      try { valor = JSON.parse(bruto); } catch { /* mantém texto */ }
      return api(`/admin/parametros/${chave}`, { method: "PUT", json: { valor } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["parametros"] }),
  });
  return (
    <>
      <TituloPainel titulo="Serviços, parâmetros e tarefas" />
      <h2 className="mb-2 text-lg font-bold text-mt-azul">Disponibilidade dos serviços</h2>
      {disp.isError && <Alerta tipo="erro" className="mb-2">{mensagemErro(disp.error)}</Alerta>}
      {servicos.data && (
        <Tabela legenda="Serviços">
          <thead><tr><Th>Código</Th><Th>Serviço</Th><Th>Disponibilidade</Th></tr></thead>
          <tbody>{servicos.data.map((s) => (
            <tr key={s.codigo}><Td>{s.codigo}</Td><Td>{s.nome}</Td><Td><Select aria-label={`Disponibilidade de ${s.nome}`} className="h-8 w-44" value={s.disponibilidade} onChange={(e) => disp.mutate({ c: s.codigo, d: e.target.value })}><option value="disponivel">disponível</option><option value="orientativo">orientativo</option><option value="indisponivel">indisponível</option></Select></Td></tr>
          ))}</tbody>
        </Tabela>
      )}
      <h2 className="mb-2 mt-6 text-lg font-bold text-mt-azul">Parâmetros</h2>
      {salvar.isError && <Alerta tipo="erro" className="mb-2">{mensagemErro(salvar.error)}</Alerta>}
      {params.data && (
        <Tabela legenda="Parâmetros da aplicação">
          <thead><tr><Th>Chave</Th><Th>Descrição</Th><Th>Valor</Th></tr></thead>
          <tbody>{params.data.map((p) => {
            const atual = JSON.stringify(p.valor.valor);
            return (
              <tr key={p.chave}><Td><code className="text-xs">{p.chave}</code></Td><Td className="text-xs">{p.descricao}</Td>
                <Td><div className="flex gap-2"><Input aria-label={`Valor de ${p.chave}`} className="h-8" value={editando[p.chave] ?? atual} onChange={(e) => setEditando({ ...editando, [p.chave]: e.target.value })} /><Button tamanho="p" disabled={(editando[p.chave] ?? atual) === atual} onClick={() => salvar.mutate({ chave: p.chave, bruto: editando[p.chave]! })}>Salvar</Button></div></Td>
              </tr>
            );
          })}</tbody>
        </Tabela>
      )}
      <h2 className="mb-2 mt-6 text-lg font-bold text-mt-azul">Fila de processamento (últimas 100)</h2>
      {tarefas.data && (
        <Tabela legenda="Tarefas de processamento">
          <thead><tr><Th>Criada</Th><Th>Tipo</Th><Th>Situação</Th><Th>Tentativas</Th><Th>Último erro</Th></tr></thead>
          <tbody>{tarefas.data.map((t) => (
            <tr key={t.id}><Td>{dataHora(t.criado_em)}</Td><Td>{t.tipo}</Td><Td><Badge tom={t.situacao === "concluida" ? "verde" : t.situacao === "falha" ? "vermelho" : "azul"}>{t.situacao}</Badge></Td><Td>{t.tentativas}/{t.max_tentativas}</Td><Td className="text-xs">{t.ultimo_erro ?? "—"}</Td></tr>
          ))}</tbody>
        </Tabela>
      )}
    </>
  );
}
