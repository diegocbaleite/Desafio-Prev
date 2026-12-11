import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileDown, Plus } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { TituloPainel } from "@/components/layout";
import { Alerta, Badge, Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Carregando, Dialog, DialogContent, DialogTrigger, Input, Select, Tabela, Td, Textarea, Th, Vazio } from "@/components/ui";
import { api, baixar, mensagemErro } from "@/lib/api";
import { atualizarAtendimento, ROTULOS_DECISAO } from "@/lib/atendimento";
import { diffLinhas } from "@/lib/diff";
import type { Relatorio, Servico } from "@/lib/tipos";
import { cn, dataHora } from "@/lib/utils";

// ------------------------------------------------------------------ relatórios
const TOM_REL: Record<string, "verde" | "vermelho" | "amarelo" | "roxo"> = { aprovado: "verde", reprovado: "vermelho", em_correcao: "amarelo", aguardando_revisao: "roxo" };

export function Relatorios() {
  const { pode } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [situacao, setSituacao] = useState("");
  const q = useQuery({ queryKey: ["relatorios", situacao], queryFn: () => api<Relatorio[]>(`/relatorios${situacao ? `?situacao=${situacao}` : ""}`), refetchInterval: 15_000 });
  const servicos = useQuery({ queryKey: ["servicos", ""], queryFn: () => api<Servico[]>("/servicos") });
  const [form, setForm] = useState({ titulo: "", inicio: "", fim: "", categoria: "", situacao: "" });
  const criar = useMutation({
    mutationFn: () => api<Relatorio>("/relatorios", { method: "POST", json: Object.fromEntries(Object.entries(form).filter(([, v]) => v)) }),
    onSuccess: (r) => {
      void atualizarAtendimento(qc);
      nav(`/painel/relatorios/${r.id}`);
    },
  });
  return (
    <>
      <TituloPainel
        titulo="Relatórios gerenciais"
        descricao="Minutas redigidas sobre os indicadores registrados; publicação somente após aprovação do gestor."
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
              <Campo id="r-cat" rotulo="Serviço"><Select id="r-cat" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}><option value="">Todos</option>{servicos.data?.map((s) => <option key={s.codigo} value={s.codigo}>{s.nome}</option>)}</Select></Campo>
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
            <option value="">Todas</option><option value="aguardando_revisao">Aguardando aprovação</option><option value="em_correcao">Em correção</option><option value="aprovado">Aprovado</option><option value="reprovado">Reprovado</option>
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
                <Td><Badge tom={TOM_REL[r.situacao] ?? "neutro"}>{r.situacao === "aguardando_revisao" ? "Aguardando aprovação" : r.situacao.replaceAll("_", " ")}</Badge></Td>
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
  const { pode } = useAuth();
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
      setComparar("");
      void atualizarAtendimento(qc);
      if (r.id !== id) nav(`/painel/relatorios/${r.id}`);
    },
  });
  if (q.isLoading) return <Carregando />;
  if (q.isError || !q.data) return <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>;
  const { relatorio: r, snapshot, revisoes, numeros_fora_do_snapshot } = q.data;
  const ehUltima = !!versoes.data?.length && Math.max(...versoes.data.map((v) => v.versao)) === r.versao;
  const podeRevisar = pode("relatorio:revisar") && ["aguardando_revisao", "em_correcao"].includes(r.situacao) && ehUltima;
  const base = versoes.data?.find((v) => v.id === comparar);
  return (
    <>
      <nav className="mb-4 flex flex-wrap gap-4 text-sm" aria-label="Voltar aos relatórios"><Link to="/painel/aprovacoes?tipo=relatorios" className="inline-flex items-center gap-1 text-mt-azul underline"><ArrowLeft className="h-4 w-4" aria-hidden />Central de aprovações</Link><Link to="/painel/relatorios" className="text-mt-azul underline">Todos os relatórios</Link></nav>
      <TituloPainel
        titulo={r.titulo}
        descricao={<span className="flex flex-wrap items-center gap-2">Versão {r.versao} <Badge tom={TOM_REL[r.situacao] ?? "neutro"}>{r.situacao === "aguardando_revisao" ? "Aguardando aprovação do gestor" : r.situacao.replaceAll("_", " ")}</Badge></span>}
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
            <Textarea aria-label="Texto do relatório" disabled={rev.isPending} value={texto} onChange={(e) => setTexto(e.target.value)} className="min-h-[28rem] text-sm" />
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
              <CardHeader><CardTitle>Aprovação do gestor</CardTitle><CardDescription>Confira os dados e registre sua decisão. Edições criam uma nova versão que precisa ser aprovada.</CardDescription></CardHeader>
              <CardContent className="grid gap-3">
                <Campo id="rel-just" rotulo="Justificativa" obrigatorio ajuda="Informe pelo menos 5 caracteres."><Textarea id="rel-just" disabled={rev.isPending} value={just} onChange={(e) => setJust(e.target.value)} /></Campo>
                {rev.isError && <Alerta tipo="erro">{mensagemErro(rev.error)}</Alerta>}
                <div className="flex flex-wrap gap-2">
                  {!editando && <Button variante="destaque" disabled={rev.isPending || just.trim().length < 5} onClick={() => rev.mutate("aprovar")} carregando={rev.isPending && rev.variables === "aprovar"}>Aprovar e liberar PDF</Button>}
                  {editando ? (
                    <><Alerta tipo="info">Salve a alteração antes de aprovar. A nova versão precisará de uma decisão do gestor.</Alerta><Button disabled={rev.isPending || just.trim().length < 5 || texto.trim().length < 50} carregando={rev.isPending} onClick={() => rev.mutate("editar")}>Salvar nova versão</Button><Button variante="contorno" disabled={rev.isPending} onClick={() => { setTexto(r.texto); setEditando(false); }}>Cancelar edição</Button></>
                  ) : (
                    <Button variante="contorno" disabled={rev.isPending} onClick={() => { setTexto(r.texto); setEditando(true); }}>Editar texto</Button>
                  )}
                  {!editando && <><Button variante="contorno" disabled={rev.isPending || just.trim().length < 5} onClick={() => rev.mutate("solicitar_correcao")}>Solicitar correção</Button><Button variante="perigo" disabled={rev.isPending || just.trim().length < 5} onClick={() => rev.mutate("reprovar")}>Reprovar relatório</Button></>}
                </div>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Indicadores do relatório</CardTitle><CardDescription>Dados registrados em {dataHora(snapshot.criado_em)}</CardDescription></CardHeader>
            <CardContent className="space-y-1 text-xs">
              <p>Os valores utilizados ficam preservados para conferir a origem do texto e da decisão.</p>
              <Link to={`/painel/dashboard?${new URLSearchParams(Object.entries(r.filtros ?? {}).filter(([, v]) => typeof v === "string") as [string, string][]).toString()}`} className="block py-2 font-semibold text-mt-azul underline">Abrir painel de indicadores</Link>
              <details><summary className="cursor-pointer text-mt-azul">Detalhes técnicos e dados registrados</summary><p className="mt-2 break-all">Hash: {snapshot.hash}</p><p>Modelo: {r.modelo} · Fórmulas: {snapshot.versao_formulas}</p><pre className="mt-2 max-h-72 overflow-auto">{JSON.stringify(snapshot.dados, null, 2)}</pre></details>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Revisões</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {revisoes.length ? revisoes.map((x) => <p key={x.criado_em}>{dataHora(x.criado_em)} · versão {x.versao} · <strong>{ROTULOS_DECISAO[x.decisao] ?? x.decisao}</strong>: {x.justificativa}</p>) : <p className="text-mt-suave">Nenhuma decisão registrada ainda.</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

