import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw, UserCheck } from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { EtapasSolicitacao, LinhaDoTempo, ListaDocumentos, SituacaoBadge } from "@/components/dominio";
import { TituloPainel } from "@/components/layout";
import { Alerta, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Carregando, Select, Tabs, TabsContent, TabsList, TabsTrigger, Vazio } from "@/components/ui";
import { DecisaoSolicitacao, EditarMinuta } from "@/features/atendimento/acoes";
import { DadosExtraidos, Dicionario, Diff, Evidencias, Verificacoes } from "@/features/atendimento/detalhes";
import { ListaSolicitacoes, RelatoriosParaAprovar, ResumoAtendimento, useResumoGestao } from "@/features/atendimento/fila";
import { api, baixar, mensagemErro } from "@/lib/api";
import { atualizarAtendimento, autoriaMinuta, ROTULOS_DECISAO } from "@/lib/atendimento";
import type { Analise, Historico } from "@/lib/tipos";
import { dataHora } from "@/lib/utils";

export function SolicitacoesGestor() {
  return <>
    <TituloPainel titulo="Solicitações dos cidadãos" descricao="Consulte pedidos, confira documentos e acompanhe as respostas." acoes={<Button asChild variante="destaque"><Link to="/painel/aprovacoes">Abrir aprovações</Link></Button>} />
    <ResumoAtendimento />
    <ListaSolicitacoes />
  </>;
}

export function CentralAprovacoes() {
  const [params, setParams] = useSearchParams();
  const tipo = params.get("tipo") === "relatorios" ? "relatorios" : "solicitacoes";
  const resumo = useResumoGestao();
  return <>
    <TituloPainel titulo="Central de aprovações" descricao="Abra uma solicitação ou relatório, confira o conteúdo e registre sua decisão como gestor." />
    <ResumoAtendimento />
    <Tabs value={tipo} onValueChange={(valor) => setParams(valor === "relatorios" ? { tipo: valor } : {})}>
      <TabsList aria-label="Tipo de aprovação">
        <TabsTrigger value="solicitacoes">Solicitações{resumo.data ? ` (${resumo.data.aguardando_aprovacao})` : ""}</TabsTrigger>
        <TabsTrigger value="relatorios">Relatórios{resumo.data ? ` (${resumo.data.relatorios_pendentes})` : ""}</TabsTrigger>
      </TabsList>
      <TabsContent value="solicitacoes"><ListaSolicitacoes apenasAprovacoes /></TabsContent>
      <TabsContent value="relatorios"><RelatoriosParaAprovar /></TabsContent>
    </Tabs>
  </>;
}

/** Tela única do gestor: ações determinadas pela autorização e pela situação na API. */
export function PedidoGestor() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["analise", id], queryFn: () => api<Analise>(`/solicitacoes/${id}/analise`),
    refetchInterval: (x) => (["RECEBIDA", "EM_PROCESSAMENTO", "APROVADA"].includes(x.state.data?.solicitacao.situacao ?? "") ? 3000 : 15_000) });
  const hist = useQuery({ queryKey: ["historico", id], queryFn: () => api<Historico[]>(`/solicitacoes/${id}/historico`), refetchInterval: 15_000 });
  const [comparar, setComparar] = useState("");
  const acao = useMutation({ mutationFn: (nome: "reprocessar" | "atribuir") => api(`/solicitacoes/${id}/${nome}`, { method: "POST" }),
    onSuccess: () => atualizarAtendimento(qc), onError: () => { void atualizarAtendimento(qc); } });
  if (q.isLoading) return <Carregando texto="Abrindo pedido…" />;
  if (q.isError || !q.data) return <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>;
  const a = q.data;
  const s = a.solicitacao;
  const atual = a.minutas.find((m) => m.id === a.minuta_vigente?.id);
  const base = a.minutas.find((m) => String(m.versao) === comparar && m.id !== atual?.id);
  const pendencias = s.pendencias.filter((p) => p.situacao === "aberta");
  return <>
    <nav className="mb-4 flex flex-wrap gap-4 text-sm" aria-label="Voltar ao atendimento">
      <Link to="/painel/solicitacoes" className="inline-flex items-center gap-1 text-mt-azul underline"><ArrowLeft className="h-4 w-4" aria-hidden />Todas as solicitações</Link>
      <Link to="/painel/aprovacoes" className="text-mt-azul underline">Central de aprovações</Link>
      <Link to={`/painel/inteligencia?solicitacao=${encodeURIComponent(id)}`} className="text-mt-azul underline">Acompanhar na Central de IA</Link>
    </nav>
    <TituloPainel titulo={s.protocolo} descricao={<span className="flex flex-wrap items-center gap-2">{s.servico_nome}<SituacaoBadge situacao={s.situacao} rotulo={s.situacao_rotulo} /></span>}
      acoes={<div className="flex flex-wrap gap-2">
        {a.acoes.assumir && <Button variante="contorno" disabled={acao.isPending} onClick={() => acao.mutate("atribuir")}><UserCheck className="h-4 w-4" aria-hidden />Assumir pedido</Button>}
        {a.acoes.reprocessar && <Button variante="contorno" disabled={acao.isPending} carregando={acao.isPending && acao.variables === "reprocessar"} onClick={() => acao.mutate("reprocessar")}><RefreshCw className="h-4 w-4" aria-hidden />Reprocessar pedido</Button>}
      </div>} />
    <EtapasSolicitacao situacao={s.situacao} />
    {acao.isError && <Alerta tipo="erro" className="mb-4">{mensagemErro(acao.error)}</Alerta>}
    {acao.isSuccess && <Alerta tipo="sucesso" className="mb-4">{acao.variables === "reprocessar" ? "Reprocessamento solicitado. Acompanhe a atualização deste pedido." : "Você assumiu o acompanhamento deste pedido."}</Alerta>}
    <div className="grid gap-5 xl:grid-cols-3">
      <div className="min-w-0 space-y-5 xl:col-span-2">
        <Card><CardHeader><CardTitle>Pedido do cidadão</CardTitle><CardDescription>{s.solicitante_nome ?? "Cidadão"} · registrado em {dataHora(s.criado_em)}</CardDescription></CardHeader><CardContent className="space-y-3 text-sm">
          <p className="whitespace-pre-line">{s.descricao}</p>
          <p className="text-mt-suave">Gestor responsável: {s.responsavel_nome ?? "Ainda não definido"} · {s.documentos.length} documento(s) enviado(s)</p>
          {s.possivel_duplicata && <Alerta tipo="aviso">Há um pedido semelhante. Confira os dados antes de aprovar para evitar respostas duplicadas.</Alerta>}
          {s.categoria_sugerida && s.categoria_sugerida !== s.categoria && <Alerta tipo="aviso">O serviço identificado nos documentos difere do informado. Confira a classificação do pedido.</Alerta>}
          {!!pendencias.length && <Alerta tipo="aviso" titulo="Pendências do pedido"><ul className="mt-1 list-disc pl-4">{pendencias.map((p) => <li key={p.id}>{p.descricao}</li>)}</ul></Alerta>}
        </CardContent></Card>
        <Tabs defaultValue="resposta">
          <TabsList aria-label="Informações do pedido"><TabsTrigger value="resposta">Resposta</TabsTrigger><TabsTrigger value="documentos">Documentos e dados</TabsTrigger><TabsTrigger value="conferencia">Conferência e fontes</TabsTrigger><TabsTrigger value="historico">Histórico</TabsTrigger></TabsList>
          <TabsContent value="resposta">
            {!atual ? <Vazio titulo="A resposta ainda está sendo preparada.">{a.acoes.orientacao}</Vazio> : <Card>
              <CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><div><CardTitle>Resposta ao cidadão</CardTitle><CardDescription>Versão {atual.versao} · preparada por {autoriaMinuta(atual.autoria)}</CardDescription></div>{a.acoes.editar_minuta && <EditarMinuta key={atual.id} solicitacaoId={s.id} minuta={atual} retificacao={s.resposta_disponivel} />}</div></CardHeader>
              <CardContent className="space-y-4">
                {a.minutas.length > 1 && <label className="flex flex-wrap items-center gap-2 text-sm">Comparar a versão atual com<Select className="h-9 w-44" aria-label="Versão para comparação" value={base ? comparar : ""} onChange={(e) => setComparar(e.target.value)}><option value="">Sem comparação</option>{a.minutas.filter((m) => m.id !== atual.id).map((m) => <option key={m.id} value={m.versao}>Versão {m.versao}</option>)}</Select></label>}
                {base ? <><Alerta tipo="info">Comparação entre as versões {base.versao} e {atual.versao}. A decisão será registrada sobre a versão atual, {atual.versao}.</Alerta><Diff antes={base.minuta_texto} depois={atual.minuta_texto} /></> : <div className="whitespace-pre-line text-sm leading-relaxed">{atual.minuta_texto}</div>}
                {!!atual.revisoes.length && <div className="space-y-2 border-t border-mt-borda pt-4 text-sm"><h3 className="font-bold text-mt-azul">Decisões desta versão</h3>{atual.revisoes.map((r) => <p key={r.criado_em}><strong>{ROTULOS_DECISAO[r.decisao] ?? r.decisao}</strong> · {dataHora(r.criado_em)}<br />{r.justificativa}</p>)}</div>}
              </CardContent>
            </Card>}
          </TabsContent>
          <TabsContent value="documentos"><div className="space-y-5"><Card><CardHeader><CardTitle>Documentos enviados</CardTitle></CardHeader><CardContent><ListaDocumentos docs={s.documentos} aoVisualizar={(d) => void baixar(`/solicitacoes/${s.id}/documentos/${d.id}/arquivo`, d.nome_original)} /></CardContent></Card><Card><CardHeader><CardTitle>Dados conferidos</CardTitle><CardDescription>Uma correção nos dados exige reprocessar o pedido antes da aprovação.</CardDescription></CardHeader><CardContent><DadosExtraidos a={a} podeCorrigir={a.acoes.corrigir_dados} /></CardContent></Card></div></TabsContent>
          <TabsContent value="conferencia"><div className="space-y-5"><Card><CardHeader><CardTitle>Conferência do pedido</CardTitle></CardHeader><CardContent><Verificacoes a={a} /></CardContent></Card>{atual && <Card><CardHeader><CardTitle>Fontes consultadas pelo TchapIA</CardTitle></CardHeader><CardContent><Evidencias m={atual} /><details className="mt-4 rounded-lg border border-mt-borda p-3"><summary className="cursor-pointer text-sm font-semibold text-mt-azul">Detalhes técnicos da análise</summary><div className="mt-4"><Dicionario m={atual} /></div></details></CardContent></Card>}</div></TabsContent>
          <TabsContent value="historico"><Card><CardHeader><CardTitle>Histórico do pedido</CardTitle><CardDescription>Etapas do processamento e decisões registradas pelo gestor.</CardDescription></CardHeader><CardContent>{hist.isError ? <Alerta tipo="erro">{mensagemErro(hist.error)}</Alerta> : hist.data ? <LinhaDoTempo itens={hist.data} /> : <Carregando />}</CardContent></Card></TabsContent>
        </Tabs>
      </div>
      <aside className="space-y-4" aria-label="Decisão e acompanhamento do pedido">
        {a.acoes.decidir && atual ? <DecisaoSolicitacao key={atual.id} solicitacaoId={s.id} minuta={atual} /> : <Alerta tipo={s.resposta_disponivel ? "sucesso" : "info"} titulo={s.resposta_disponivel ? "Resposta enviada" : "Próxima etapa"}>{a.acoes.orientacao}</Alerta>}
        {s.resposta_disponivel && <Button asChild variante="destaque" className="w-full"><Link to={`/solicitacoes/${s.id}/resposta`}>Ver resposta publicada</Link></Button>}
        <Card><CardHeader><CardTitle>Como aprovar este pedido</CardTitle></CardHeader><CardContent><ol className="list-decimal space-y-2 pl-4 text-sm"><li>Confira o pedido e os documentos do cidadão.</li><li>Leia a resposta preparada e as fontes consultadas.</li><li>Edite o texto, se necessário.</li><li>Preencha a justificativa e clique em <strong>Aprovar e enviar ao cidadão</strong>.</li></ol></CardContent></Card>
        <Link to={`/painel/auditoria?protocolo=${encodeURIComponent(s.protocolo)}`} className="block text-sm text-mt-azul underline">Consultar auditoria deste pedido</Link>
      </aside>
    </div>
  </>;
}
