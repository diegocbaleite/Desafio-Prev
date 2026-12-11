import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ClipboardCheck, FileText, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ROTULOS_SITUACAO, SituacaoBadge } from "@/components/dominio";
import { Alerta, Badge, Button, Campo, Carregando, Input, Paginacao, Select, Tabela, Td, Th, Vazio } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import type { Pagina, Relatorio, ResumoGestao, Servico, SolicitacaoResumo } from "@/lib/tipos";
import { dataHora } from "@/lib/utils";

export function useResumoGestao() {
  return useQuery({ queryKey: ["gestao", "resumo"], queryFn: () => api<ResumoGestao>("/solicitacoes/resumo-gestao"), refetchInterval: 15_000 });
}

export function ResumoAtendimento() {
  const q = useResumoGestao();
  const itens = [
    { titulo: "Aguardando aprovação", valor: q.data?.aguardando_aprovacao, to: "/painel/aprovacoes", destaque: true },
    { titulo: "Relatórios para aprovar", valor: q.data?.relatorios_pendentes, to: "/painel/aprovacoes?tipo=relatorios" },
    { titulo: "Pedidos em correção", valor: q.data?.em_correcao, to: "/painel/solicitacoes?situacao=EM_CORRECAO,REPROVADA" },
    { titulo: "Aguardando o cidadão", valor: q.data?.aguardando_cidadao, to: "/painel/solicitacoes?situacao=AGUARDANDO_COMPLEMENTACAO" },
  ];
  return (
    <section aria-label="Resumo do atendimento" className="mb-6">
      {q.isError && <Alerta tipo="erro" className="mb-3">{mensagemErro(q.error)}</Alerta>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {itens.map((item) => <Link key={item.titulo} to={item.to} className={`group rounded-2xl border p-4 shadow-sm transition-colors ${item.destaque ? "border-mt-verde bg-emerald-50 hover:bg-emerald-100" : "border-mt-borda bg-white hover:bg-mt-fundo"}`}>
          <p className="text-sm font-semibold text-mt-azul">{item.titulo}</p>
          <div className="mt-2 flex items-center justify-between"><strong className="text-3xl text-mt-petroleo">{item.valor ?? "—"}</strong><ArrowRight className="h-5 w-5 text-mt-verde-escuro transition-transform group-hover:translate-x-1" aria-hidden /></div>
          <p className="mt-1 text-xs text-mt-suave">{item.destaque ? "Abrir central de aprovações" : "Ver detalhes"}</p>
        </Link>)}
      </div>
    </section>
  );
}

export function ListaSolicitacoes({ apenasAprovacoes = false }: { apenasAprovacoes?: boolean }) {
  const [params, setParams] = useSearchParams();
  const [textoBusca, setTextoBusca] = useState(params.get("busca") ?? "");
  const paginaInformada = Number(params.get("pagina") ?? 1);
  const pagina = Number.isSafeInteger(paginaInformada) && paginaInformada > 0 ? paginaInformada : 1;
  const situacao = params.get("situacao") ?? (apenasAprovacoes ? "AGUARDANDO_REVISAO" : "");
  const filtros = new URLSearchParams({ pagina: String(pagina), tamanho: "15", ordenar: "-atualizado_em" });
  if (situacao) filtros.set("situacao", situacao);
  for (const chave of ["busca", "categoria"]) if (params.get(chave)) filtros.set(chave, params.get(chave)!);
  const q = useQuery({ queryKey: ["gestao", "solicitacoes", filtros.toString()], queryFn: () => api<Pagina<SolicitacaoResumo>>(`/solicitacoes?${filtros}`), refetchInterval: 15_000 });
  const servicos = useQuery({ queryKey: ["servicos", ""], queryFn: () => api<Servico[]>("/servicos") });
  function mudar(chave: string, valor: string) {
    const novos = new URLSearchParams(params);
    if (valor || chave === "situacao") novos.set(chave, valor); else novos.delete(chave);
    if (chave !== "pagina") novos.delete("pagina");
    setParams(novos);
  }
  return (
    <section aria-label={apenasAprovacoes ? "Solicitações para aprovação" : "Todas as solicitações"}>
      <form className="mb-4 grid items-end gap-3 rounded-xl border border-mt-borda bg-white p-4 sm:grid-cols-2 xl:grid-cols-4" role="search" onSubmit={(e) => { e.preventDefault(); mudar("busca", textoBusca.trim()); }}>
        <Campo id="busca-gestor" rotulo="Buscar pedido ou cidadão"><div className="flex gap-2"><Input id="busca-gestor" placeholder="Protocolo, nome ou descrição" value={textoBusca} onChange={(e) => setTextoBusca(e.target.value)} /><Button type="submit" tamanho="icone" aria-label="Buscar solicitações"><Search className="h-4 w-4" /></Button></div></Campo>
        <Campo id="situacao-gestor" rotulo="Situação"><Select id="situacao-gestor" value={situacao} onChange={(e) => mudar("situacao", e.target.value)}>
          <option value="">Todas as situações</option>
          {Object.entries(ROTULOS_SITUACAO).map(([codigo, rotulo]) => <option key={codigo} value={codigo}>{rotulo}</option>)}
          {situacao.includes(",") && <option value={situacao}>Em correção ou reprovadas</option>}
        </Select></Campo>
        <Campo id="servico-gestor" rotulo="Serviço"><Select id="servico-gestor" value={params.get("categoria") ?? ""} onChange={(e) => mudar("categoria", e.target.value)}><option value="">Todos os serviços</option>{servicos.data?.map((s) => <option key={s.codigo} value={s.codigo}>{s.nome}</option>)}</Select></Campo>
        <div className="flex flex-wrap gap-2"><Button type="button" variante="contorno" disabled={q.isFetching} onClick={() => void q.refetch()}><RefreshCw className="h-4 w-4" aria-hidden />Atualizar</Button><Button type="button" variante="fantasma" onClick={() => { setTextoBusca(""); setParams(apenasAprovacoes ? { situacao: "AGUARDANDO_REVISAO" } : {}); }}>Limpar filtros</Button></div>
      </form>
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && <p className="mb-3 text-sm text-mt-suave">{q.data.total} solicitação(ões) encontrada(s). Abra um pedido para conferir os documentos e registrar sua decisão.</p>}
      {q.data && !q.data.itens.length && <Vazio titulo={apenasAprovacoes ? "Nenhum pedido aguardando nesta situação." : "Nenhuma solicitação encontrada."}><Button asChild variante="contorno" className="mt-2"><Link to="/painel/solicitacoes">Ver todas as solicitações</Link></Button></Vazio>}
      {!!q.data?.itens.length && <>
        <Tabela legenda="Solicitações dos cidadãos"><thead><tr><Th>Pedido</Th><Th>Cidadão</Th><Th>Situação</Th><Th>Pendências</Th><Th>Atualização</Th><Th>Ação</Th></tr></thead>
          <tbody>{q.data.itens.map((s) => <tr key={s.id}>
            <Td><Link to={`/painel/solicitacoes/${s.id}`} className="font-bold text-mt-azul underline">{s.protocolo}</Link><p className="mt-1 text-xs text-mt-suave">{s.servico_nome}</p></Td>
            <Td>{s.solicitante_nome ?? "Cidadão"}{s.responsavel_nome && <p className="mt-1 text-xs text-mt-suave">Gestor: {s.responsavel_nome}</p>}</Td>
            <Td><SituacaoBadge situacao={s.situacao} rotulo={s.situacao_rotulo} /></Td><Td>{s.pendencias_abertas ? <Badge tom="amarelo">{s.pendencias_abertas} pendente(s)</Badge> : "Sem pendências"}</Td>
            <Td className="text-xs">{dataHora(s.atualizado_em)}</Td><Td><Button asChild tamanho="p" variante={s.situacao === "AGUARDANDO_REVISAO" ? "destaque" : "contorno"}><Link to={`/painel/solicitacoes/${s.id}`}>{s.situacao === "AGUARDANDO_REVISAO" ? "Revisar e aprovar" : "Abrir pedido"}<ArrowRight className="h-4 w-4" aria-hidden /></Link></Button></Td>
          </tr>)}</tbody>
        </Tabela><Paginacao pagina={pagina} total={q.data.total} tamanho={15} onMudar={(p) => mudar("pagina", String(p))} />
      </>}
    </section>
  );
}

export function RelatoriosParaAprovar() {
  const q = useQuery({ queryKey: ["relatorios", "pendentes"], queryFn: () => api<Relatorio[]>("/relatorios?situacao=aguardando_revisao,em_correcao"), refetchInterval: 15_000 });
  return <section aria-label="Relatórios para aprovação">
    <p className="mb-4 text-sm text-mt-suave">Confira os indicadores e o texto do relatório antes de aprovar. A aprovação libera o PDF para download.</p>
    {q.isLoading && <Carregando />}{q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
    {q.data && !q.data.length && <Vazio titulo="Nenhum relatório aguardando aprovação."><Button asChild variante="contorno" className="mt-2"><Link to="/painel/relatorios">Gerenciar relatórios</Link></Button></Vazio>}
    {!!q.data?.length && <Tabela legenda="Relatórios pendentes"><thead><tr><Th>Relatório</Th><Th>Versão</Th><Th>Situação</Th><Th>Ação</Th></tr></thead><tbody>{q.data.map((r) => <tr key={r.id}><Td><span className="flex items-center gap-2"><FileText className="h-4 w-4" aria-hidden />{r.titulo}</span></Td><Td>{r.versao}</Td><Td><Badge tom="amarelo">{r.situacao === "em_correcao" ? "Em correção" : "Aguardando aprovação"}</Badge></Td><Td><Button asChild tamanho="p" variante="destaque"><Link to={`/painel/relatorios/${r.id}`}><ClipboardCheck className="h-4 w-4" aria-hidden />Revisar relatório</Link></Button></Td></tr>)}</tbody></Tabela>}
  </section>;
}
