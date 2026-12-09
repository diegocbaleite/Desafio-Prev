import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Pencil, RefreshCw, UserCheck } from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { LinhaDoTempo, ListaDocumentos, SituacaoBadge } from "@/components/dominio";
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Td,
  Textarea,
  Th,
  Vazio,
} from "@/components/ui";
import { api, baixar, mensagemErro } from "@/lib/api";
import { diffLinhas } from "@/lib/diff";
import type { Analise, Historico, MinutaInfo, Pagina, SolicitacaoResumo } from "@/lib/tipos";
import { cn, dataHora } from "@/lib/utils";

// ------------------------------------------------------------------ filas
function TabelaFila({ itens, base }: { itens: SolicitacaoResumo[]; base: string }) {
  return (
    <Tabela legenda="Fila de solicitações">
      <thead>
        <tr><Th>Protocolo</Th><Th>Serviço</Th><Th>Solicitante</Th><Th>Situação</Th><Th>Pendências</Th><Th>Responsável</Th><Th>Atualizada</Th></tr>
      </thead>
      <tbody>
        {itens.map((s) => (
          <tr key={s.id}>
            <Td><Link className="font-semibold text-mt-azul underline" to={`${base}/${s.id}`}>{s.protocolo}</Link></Td>
            <Td>{s.servico_nome}</Td>
            <Td>{s.solicitante_nome ?? "—"}</Td>
            <Td><SituacaoBadge situacao={s.situacao} rotulo={s.situacao_rotulo} /></Td>
            <Td>{s.pendencias_abertas || "—"}</Td>
            <Td>{s.responsavel_nome ?? <span className="text-mt-suave">não atribuída</span>}</Td>
            <Td>{dataHora(s.atualizado_em)}</Td>
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

export function FilaAnalista() {
  const [params, setParams] = useSearchParams();
  const situacao = params.get("situacao") ?? "";
  const pagina = Number(params.get("pagina") ?? 1);
  const q = useQuery({
    queryKey: ["fila-analista", situacao, pagina],
    queryFn: () => api<Pagina<SolicitacaoResumo>>(`/solicitacoes?pagina=${pagina}&tamanho=20${situacao ? `&situacao=${situacao}` : ""}`),
    refetchInterval: 15_000,
  });
  return (
    <>
      <TituloPainel titulo="Fila de análise" descricao="Solicitações atribuídas a você ou ainda sem responsável." />
      <div className="mb-4 max-w-xs">
        <Campo id="fila-sit" rotulo="Situação">
          <Select id="fila-sit" value={situacao} onChange={(e) => setParams(e.target.value ? { situacao: e.target.value } : {})}>
            <option value="">Todas</option>
            <option value="AGUARDANDO_COMPLEMENTACAO">Aguardando complementação</option>
            <option value="ERRO_PROCESSAMENTO">Erro de processamento</option>
            <option value="REPROVADA">Reprovada (reprocessar)</option>
            <option value="EM_CORRECAO">Em correção</option>
            <option value="AGUARDANDO_REVISAO">Aguardando revisão</option>
          </Select>
        </Campo>
      </div>
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && !q.data.itens.length && <Vazio titulo="Fila vazia." />}
      {!!q.data?.itens.length && (
        <>
          <TabelaFila itens={q.data.itens} base="/painel/fila" />
          <Paginacao pagina={pagina} total={q.data.total} tamanho={20} onMudar={(p) => setParams({ ...(situacao ? { situacao } : {}), pagina: String(p) })} />
        </>
      )}
    </>
  );
}

export function FilaRevisao() {
  const [situacao, setSituacao] = useState("AGUARDANDO_REVISAO");
  const [pagina, setPagina] = useState(1);
  const q = useQuery({
    queryKey: ["fila-revisao", situacao, pagina],
    queryFn: () => api<Pagina<SolicitacaoResumo>>(`/revisoes/individuais?situacao=${situacao}&pagina=${pagina}&tamanho=20`),
    refetchInterval: 15_000,
  });
  return (
    <>
      <TituloPainel titulo="Revisão individual" descricao="Nenhuma resposta individual é publicada sem a sua decisão. Você não pode aprovar versões que você mesmo editou." />
      <div className="mb-4 max-w-xs">
        <Campo id="rev-sit" rotulo="Situação">
          <Select id="rev-sit" value={situacao} onChange={(e) => { setSituacao(e.target.value); setPagina(1); }}>
            <option value="AGUARDANDO_REVISAO">Aguardando revisão</option>
            <option value="EM_CORRECAO">Em correção</option>
            <option value="RESPONDIDA">Respondidas</option>
            <option value="REPROVADA">Reprovadas</option>
          </Select>
        </Campo>
      </div>
      {q.isLoading && <Carregando />}
      {q.isError && <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>}
      {q.data && !q.data.itens.length && <Vazio titulo="Nada para revisar nesta situação." />}
      {!!q.data?.itens.length && (
        <>
          <TabelaFila itens={q.data.itens} base="/painel/revisao" />
          <Paginacao pagina={pagina} total={q.data.total} tamanho={20} onMudar={setPagina} />
        </>
      )}
    </>
  );
}

// ------------------------------------------------------------------ blocos de análise
function DadosExtraidos({ a, podeCorrigir }: { a: Analise; podeCorrigir: boolean }) {
  const qc = useQueryClient();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [just, setJust] = useState("");
  const m = useMutation({
    mutationFn: (id: string) => api(`/solicitacoes/${a.solicitacao.id}/dados-extraidos/${id}`, { method: "PATCH", json: { valor, justificativa: just } }),
    onSuccess: () => {
      setEditando(null);
      void qc.invalidateQueries({ queryKey: ["analise", a.solicitacao.id] });
    },
  });
  const campos = a.dados_extraidos.filter((d) => d.campo);
  if (!campos.length) return <p className="text-sm text-mt-suave">Nenhum campo estruturado extraído (os trechos de texto aparecem nas evidências).</p>;
  return (
    <Tabela legenda="Dados extraídos dos documentos">
      <thead><tr><Th>Campo</Th><Th>Valor</Th><Th>Origem (arquivo · página · linha)</Th><Th>Método</Th>{podeCorrigir && <Th>Ação</Th>}</tr></thead>
      <tbody>
        {campos.map((d) => (
          <tr key={d.id}>
            <Td className="font-semibold">{d.campo}</Td>
            <Td>
              {editando === d.id ? (
                <div className="grid gap-2">
                  <Input aria-label="Novo valor" value={valor} onChange={(e) => setValor(e.target.value)} />
                  <Input aria-label="Justificativa da correção" placeholder="Justificativa (obrigatória)" value={just} onChange={(e) => setJust(e.target.value)} />
                  <div className="flex gap-2">
                    <Button tamanho="p" carregando={m.isPending} disabled={just.trim().length < 5} onClick={() => m.mutate(d.id)}>Salvar</Button>
                    <Button tamanho="p" variante="contorno" onClick={() => setEditando(null)}>Cancelar</Button>
                  </div>
                  {m.isError && <p className="text-xs text-red-700">{mensagemErro(m.error)}</p>}
                </div>
              ) : (
                <>
                  {d.valor ?? "—"}
                  {d.corrigido && <p className="text-xs text-amber-800">corrigido · original: {d.valor_original}</p>}
                </>
              )}
            </Td>
            <Td className="text-xs">
              {d.documento ?? "formulário"} {d.pagina ? `· p. ${d.pagina}` : ""} {d.linha ? `· l. ${d.linha}` : ""}
              {d.trecho && <p className="mt-1 line-clamp-2 text-mt-suave">“{d.trecho}”</p>}
            </Td>
            <Td className="text-xs">{d.metodo}</Td>
            {podeCorrigir && (
              <Td>
                {editando !== d.id && (
                  <Button tamanho="p" variante="fantasma" onClick={() => { setEditando(d.id); setValor(d.valor ?? ""); setJust(""); }} aria-label={`Corrigir ${d.campo}`}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                )}
              </Td>
            )}
          </tr>
        ))}
      </tbody>
    </Tabela>
  );
}

function Verificacoes({ a }: { a: Analise }) {
  const tom = { conforme: "verde", nao_conforme: "vermelho", inconclusivo: "amarelo" } as const;
  return (
    <ul className="space-y-2 text-sm">
      {a.verificacoes.map((v) => (
        <li key={v.codigo} className="rounded-md border border-mt-borda bg-white p-3">
          <div className="flex flex-wrap items-center gap-2"><code className="text-xs">{v.codigo}</code><Badge tom={tom[v.resultado as keyof typeof tom] ?? "neutro"}>{v.resultado}</Badge></div>
          <p className="mt-1">{v.descricao}</p>
          {v.detalhe && <p className="text-xs text-mt-suave">{v.detalhe}</p>}
          {v.fonte && <p className="text-xs text-mt-suave">Fonte: {v.fonte}</p>}
        </li>
      ))}
      {!a.verificacoes.length && <li className="text-mt-suave">Sem verificações registradas.</li>}
    </ul>
  );
}

function Evidencias({ m }: { m: MinutaInfo }) {
  const d = m.dicionario;
  return (
    <div className="space-y-3">
      <p className="text-xs text-mt-suave">Pontuação = posição combinada da busca híbrida (RRF); não é probabilidade de acerto. Cobertura das evidências: <strong>{m.cobertura_evidencias}</strong>.</p>
      {d.fontes.map((f, i) => (
        <article key={`${f.identificador}-${i}`} className="rounded-md border border-mt-borda bg-white p-3 text-sm">
          <header className="flex flex-wrap items-center gap-2">
            <strong className="text-mt-azul">[{i + 1}] {f.titulo}</strong>
            {f.pagina && <Badge>p. {f.pagina}</Badge>}
            <Badge tom={f.situacao_vigencia === "vigente" ? "verde" : "amarelo"}>{f.situacao_vigencia}</Badge>
            {f.pontuacao != null && <span className="text-xs text-mt-suave">RRF {f.pontuacao.toFixed(4)}</span>}
            {f.url && <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-mt-azul underline">abrir <ExternalLink className="h-3 w-3" aria-hidden /></a>}
          </header>
          <blockquote className="mt-2 border-l-4 border-mt-verde pl-3 text-mt-suave">{f.trecho}</blockquote>
        </article>
      ))}
      {!d.fontes.length && <Alerta tipo="aviso">Nenhuma evidência recuperada — a minuta deve indicar encaminhamento à análise humana.</Alerta>}
    </div>
  );
}

function Dicionario({ m }: { m: MinutaInfo }) {
  const d = m.dicionario;
  return (
    <div className="space-y-4 text-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <p><strong>Resultado proposto:</strong> {d.resultado_proposto?.tipo.replaceAll("_", " ") ?? "—"}</p>
        <p><strong>Cobertura:</strong> {d.resultado_proposto?.cobertura_evidencias ?? "—"}</p>
        <p className="sm:col-span-2"><strong>Resumo:</strong> {d.resultado_proposto?.resumo}</p>
        <p><strong>Modelo:</strong> {d.modelo}</p><p><strong>Prompt:</strong> {d.versao_prompt}</p>
      </div>
      <Tabela legenda="Dados verificados (dicionário RF10)">
        <thead><tr><Th>Campo</Th><Th>Valor</Th><Th>Origem</Th></tr></thead>
        <tbody>
          {Object.entries(d.dados_extraidos).map(([k, v]) => (
            <tr key={k}><Td className="font-semibold">{k}</Td><Td>{String(v.valor ?? "—")}</Td><Td className="text-xs">{v.origem}{v.documento ? ` · ${v.documento}` : ""}{v.pagina ? ` · p. ${v.pagina}` : ""}</Td></tr>
          ))}
        </tbody>
      </Tabela>
      {!!d.pendencias.length && (
        <div><p className="font-bold text-mt-azul">Pendências</p><ul className="list-disc pl-5">{d.pendencias.map((p) => <li key={p.descricao}>{p.descricao}</li>)}</ul></div>
      )}
      <details className="rounded-md border border-mt-borda bg-white p-3">
        <summary className="cursor-pointer font-semibold text-mt-azul">JSON completo do dicionário (contrato v1.0)</summary>
        <pre className="mt-2 max-h-96 overflow-auto text-xs">{JSON.stringify(d, null, 2)}</pre>
      </details>
    </div>
  );
}

function Diff({ antes, depois }: { antes: string; depois: string }) {
  const linhas = diffLinhas(antes, depois);
  return (
    <pre className="max-h-[32rem] overflow-auto rounded-md border border-mt-borda bg-white p-3 text-xs leading-relaxed" aria-label="Diferenças entre versões">
      {linhas.map((l, i) => (
        <div key={i} className={cn(l.tipo === "adicionada" && "bg-emerald-100 text-emerald-950", l.tipo === "removida" && "bg-red-100 text-red-950 line-through")}>
          <span aria-hidden>{l.tipo === "adicionada" ? "+ " : l.tipo === "removida" ? "- " : "  "}</span>
          <span className="sr-only">{l.tipo === "adicionada" ? "adicionada: " : l.tipo === "removida" ? "removida: " : ""}</span>
          {l.texto || " "}
        </div>
      ))}
    </pre>
  );
}

function EditarMinuta({ solicitacaoId, minuta }: { solicitacaoId: string; minuta: MinutaInfo }) {
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(minuta.minuta_texto);
  const [just, setJust] = useState("");
  const m = useMutation({
    mutationFn: () => api(`/revisoes/individuais/${solicitacaoId}/minuta`, { method: "POST", json: { minuta_texto: texto, versao_base: minuta.versao, justificativa: just } }),
    onSuccess: () => {
      setAberto(false);
      void qc.invalidateQueries({ queryKey: ["analise", solicitacaoId] });
    },
  });
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild><Button variante="contorno"><Pencil className="h-4 w-4" aria-hidden /> Editar minuta</Button></DialogTrigger>
      <DialogContent titulo={`Editar minuta (base v${minuta.versao})`} descricao="A edição cria uma nova versão, invalida aprovações anteriores e exige aprovação por outro revisor." className="max-w-3xl">
        <div className="grid gap-3">
          <Campo id="txt-minuta" rotulo="Texto da minuta"><Textarea id="txt-minuta" value={texto} onChange={(e) => setTexto(e.target.value)} className="min-h-80 font-mono text-xs" /></Campo>
          <Campo id="just-minuta" rotulo="Justificativa" obrigatorio><Input id="just-minuta" value={just} onChange={(e) => setJust(e.target.value)} /></Campo>
          {m.isError && <Alerta tipo="erro">{mensagemErro(m.error)}</Alerta>}
          <Button onClick={() => m.mutate()} carregando={m.isPending} disabled={just.trim().length < 5 || texto.trim().length < 20}>Salvar nova versão</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Decisao({ solicitacaoId, minuta, vigente }: { solicitacaoId: string; minuta: MinutaInfo; vigente: NonNullable<Analise["minuta_vigente"]> }) {
  const qc = useQueryClient();
  const [just, setJust] = useState("");
  const m = useMutation({
    mutationFn: (acao: "aprovar" | "reprovar" | "solicitar-correcao") =>
      api(`/revisoes/individuais/${solicitacaoId}/${acao}`, { method: "POST", json: { justificativa: just, versao: vigente.versao, hash_conteudo: vigente.hash_conteudo } }),
    onSuccess: () => {
      setJust("");
      void qc.invalidateQueries({ queryKey: ["analise", solicitacaoId] });
      void qc.invalidateQueries({ queryKey: ["fila-revisao"] });
    },
  });
  return (
    <Card className="border-mt-azul">
      <CardHeader>
        <CardTitle>Decisão humana</CardTitle>
        <CardDescription>Você está decidindo sobre a versão <strong>v{vigente.versao}</strong> (hash {vigente.hash_conteudo.slice(0, 12)}…). Se a minuta mudar, a decisão será recusada.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Campo id="just-decisao" rotulo="Justificativa" obrigatorio ajuda="Registrada na trilha de auditoria.">
          <Textarea id="just-decisao" value={just} onChange={(e) => setJust(e.target.value)} />
        </Campo>
        {m.isError && <Alerta tipo="erro">{mensagemErro(m.error)}</Alerta>}
        {m.isSuccess && <Alerta tipo="sucesso">Decisão registrada.</Alerta>}
        <div className="flex flex-wrap gap-2">
          <Button variante="destaque" disabled={just.trim().length < 5} carregando={m.isPending && m.variables === "aprovar"} onClick={() => m.mutate("aprovar")}>Aprovar e publicar</Button>
          <Button variante="contorno" disabled={just.trim().length < 5} onClick={() => m.mutate("solicitar-correcao")}>Solicitar correção</Button>
          <Button variante="perigo" disabled={just.trim().length < 5} onClick={() => m.mutate("reprovar")}>Reprovar</Button>
        </div>
        <p className="text-xs text-mt-suave">Minuta gerada por: {minuta.autoria} · modelo {minuta.modelo}</p>
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------------------ página de análise (analista e revisor)
export function AnaliseSolicitacao({ modo }: { modo: "analista" | "revisor" }) {
  const { id = "" } = useParams();
  const { pode } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["analise", id], queryFn: () => api<Analise>(`/solicitacoes/${id}/analise`), refetchInterval: (x) => (x.state.data?.solicitacao.situacao === "EM_PROCESSAMENTO" ? 3000 : false) });
  const hist = useQuery({ queryKey: ["historico", id], queryFn: () => api<Historico[]>(`/solicitacoes/${id}/historico`) });
  const [comparar, setComparar] = useState<number | null>(null);
  const reproc = useMutation({ mutationFn: () => api(`/solicitacoes/${id}/reprocessar`, { method: "POST" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["analise", id] }) });
  const atribuir = useMutation({ mutationFn: () => api(`/solicitacoes/${id}/atribuir`, { method: "POST" }), onSuccess: () => qc.invalidateQueries({ queryKey: ["analise", id] }) });

  if (q.isLoading) return <Carregando />;
  if (q.isError || !q.data) return <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>;
  const a = q.data;
  const s = a.solicitacao;
  const minutas = a.minutas;
  const atual = minutas.find((m) => m.id === a.minuta_vigente?.id) ?? minutas[minutas.length - 1];
  const base = comparar != null ? minutas.find((m) => m.versao === comparar) : undefined;
  const podeDecidir = modo === "revisor" && pode("revisao_individual:decidir") && s.situacao === "AGUARDANDO_REVISAO" && a.minuta_vigente?.situacao === "aguardando_revisao";

  return (
    <>
      <TituloPainel
        titulo={`${s.protocolo} — ${s.servico_nome}`}
        descricao={<span className="flex flex-wrap items-center gap-2"><SituacaoBadge situacao={s.situacao} rotulo={s.situacao_rotulo} /> solicitante: {s.solicitante_nome ?? "—"} · responsável: {s.responsavel_nome ?? "—"}{s.possivel_duplicata && <Badge tom="amarelo">possível duplicidade</Badge>}{s.categoria_sugerida && s.categoria_sugerida !== s.categoria && <Badge tom="roxo">classificação sugerida: {s.categoria_sugerida}</Badge>}</span>}
        acoes={
          <div className="flex flex-wrap gap-2">
            {pode("solicitacao:atribuir") && !s.responsavel_nome && <Button variante="contorno" onClick={() => atribuir.mutate()} carregando={atribuir.isPending}><UserCheck className="h-4 w-4" aria-hidden /> Assumir</Button>}
            {pode("solicitacao:reprocessar") && ["REPROVADA", "EM_CORRECAO", "ERRO_PROCESSAMENTO", "AGUARDANDO_COMPLEMENTACAO", "RECEBIDA"].includes(s.situacao) && (
              <Button variante="contorno" onClick={() => reproc.mutate()} carregando={reproc.isPending}><RefreshCw className="h-4 w-4" aria-hidden /> Reprocessar</Button>
            )}
            {pode("minuta:editar") && atual && ["AGUARDANDO_REVISAO", "EM_CORRECAO", "REPROVADA"].includes(s.situacao) && <EditarMinuta solicitacaoId={s.id} minuta={atual} />}
          </div>
        }
      />
      {(reproc.isError || atribuir.isError) && <Alerta tipo="erro" className="mb-4">{mensagemErro(reproc.error ?? atribuir.error)}</Alerta>}
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Tabs defaultValue="minuta">
            <TabsList>
              <TabsTrigger value="minuta">Minuta</TabsTrigger>
              <TabsTrigger value="evidencias">Evidências</TabsTrigger>
              <TabsTrigger value="dicionario">Dicionário RF10</TabsTrigger>
              <TabsTrigger value="dados">Dados extraídos</TabsTrigger>
              <TabsTrigger value="verificacoes">Verificações</TabsTrigger>
              <TabsTrigger value="documentos">Documentos</TabsTrigger>
            </TabsList>
            <TabsContent value="minuta">
              {!atual ? <Vazio titulo="Nenhuma minuta gerada ainda." /> : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge tom="azul">v{atual.versao}</Badge><Badge>{atual.situacao}</Badge><Badge tom="roxo">autoria: {atual.autoria}</Badge>
                    {minutas.length > 1 && (
                      <label className="ml-auto flex items-center gap-2 text-xs">Comparar com
                        <Select className="h-8 w-28" value={comparar ?? ""} onChange={(e) => setComparar(e.target.value ? Number(e.target.value) : null)}>
                          <option value="">—</option>
                          {minutas.filter((m) => m.versao !== atual.versao).map((m) => <option key={m.id} value={m.versao}>v{m.versao}</option>)}
                        </Select>
                      </label>
                    )}
                  </div>
                  {base ? <Diff antes={base.minuta_texto} depois={atual.minuta_texto} /> : <div className="whitespace-pre-line rounded-md border border-mt-borda bg-white p-4 text-sm leading-relaxed">{atual.minuta_texto}</div>}
                  {atual.revisoes.length > 0 && (
                    <div className="text-sm"><p className="font-bold text-mt-azul">Revisões desta versão</p>{atual.revisoes.map((r) => <p key={r.criado_em}>{dataHora(r.criado_em)} — <strong>{r.decisao}</strong>: {r.justificativa}</p>)}</div>
                  )}
                </div>
              )}
            </TabsContent>
            <TabsContent value="evidencias">{atual ? <Evidencias m={atual} /> : <Vazio titulo="Sem minuta." />}</TabsContent>
            <TabsContent value="dicionario">{atual ? <Dicionario m={atual} /> : <Vazio titulo="Sem minuta." />}</TabsContent>
            <TabsContent value="dados"><DadosExtraidos a={a} podeCorrigir={pode("dados:corrigir") && ["AGUARDANDO_REVISAO", "EM_CORRECAO", "REPROVADA", "AGUARDANDO_COMPLEMENTACAO"].includes(s.situacao)} /></TabsContent>
            <TabsContent value="verificacoes"><Verificacoes a={a} /></TabsContent>
            <TabsContent value="documentos"><ListaDocumentos docs={s.documentos} aoVisualizar={(d) => void baixar(`/solicitacoes/${s.id}/documentos/${d.id}/arquivo`, d.nome_original)} /></TabsContent>
          </Tabs>
        </div>
        <div className="space-y-5">
          {podeDecidir && atual && a.minuta_vigente && <Decisao solicitacaoId={s.id} minuta={atual} vigente={a.minuta_vigente} />}
          {modo === "revisor" && !podeDecidir && <Alerta tipo="info">Decisão indisponível na situação atual ({s.situacao_rotulo}).</Alerta>}
          <Card>
            <CardHeader><CardTitle>Pedido</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="whitespace-pre-line">{s.descricao}</p>
              {s.pendencias.filter((p) => p.situacao === "aberta").map((p) => <Alerta key={p.id} tipo="aviso">{p.descricao}</Alerta>)}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Histórico</CardTitle></CardHeader>
            <CardContent>{hist.data ? <LinhaDoTempo itens={hist.data} /> : <Carregando />}</CardContent>
          </Card>
          <Link to={`/painel/auditoria?protocolo=${s.protocolo}`} className="block text-sm text-mt-azul underline">Ver trilha de auditoria</Link>
        </div>
      </div>
    </>
  );
}
