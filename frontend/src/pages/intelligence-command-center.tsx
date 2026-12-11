import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowUpRight, Bot, CheckCircle2, Clock3, FileCheck2, Fingerprint, ListChecks, Maximize2, Minimize2, Moon, Radio, ShieldCheck, Sun, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Alerta, Carregando } from "@/components/ui";
import { acompanharEventos, eventosDaExecucao, mesclarEventos, recuperarHistorico, resumirEtapas, type EventoAI } from "@/features/inteligencia/stream";
import { ApresentacaoAI } from "@/features/inteligencia/apresentacao";
import { api, mensagemErro } from "@/lib/api";
import { dataHora } from "@/lib/utils";
import "./intelligence-command-center.css";
import { OperacoesAI } from "@/features/inteligencia/operacoes";

interface Execucao { id: string; solicitacao_id: string | null; protocolo: string | null; situacao: string; inicio: string; fim: string | null; plano: string[]; duracao_ms: number | null; tentativa: number; tokens_entrada: number | null; tokens_saida: number | null; custo_estimado_usd: number | null; erro: string | null }
interface Snapshot { agente: string; gerado_em?: string; eventos: EventoAI[]; cursor: string; execucoes: Execucao[]; documentos_processados: number; documentos_rejeitados: number;
  metricas: { ferramenta: string; execucoes: number; sucessos: number; falhas: number; tempo_medio_ms: number | null; taxa_sucesso: number }[];
  workflows: { id: string; ferramenta: string; situacao: string; solicitacao_id: string | null; execucao_id?: string | null; tentativas: number; workflows: { execucao_n8n: string; orquestrador_n8n: string }[] }[];
  indicadores?: { pendencias_abertas: number; aguardando_revisao: number; respostas_aprovadas: number; taxa_falhas: number | null };
  seguranca_categorias?: Record<string, number>;
  seguranca: { id: string; acao: string; horario: string; resultado: string }[]; disponibilidade: Record<string, string> }
const FERRAMENTAS = [
  { codigo: "MTP01", nome: "Aposentadoria", x: 175, y: 105 }, { codigo: "MTP02", nome: "Simulação previdenciária", x: 825, y: 105 },
  { codigo: "MTP03", nome: "Averbação", x: 825, y: 380 }, { codigo: "MTP04", nome: "Análise documental", x: 175, y: 380 },
  { codigo: "MTP05", nome: "Consulta de protocolo", x: 500, y: 490 },
];
const ROTULOS: Record<string, string> = { REQUEST_RECEIVED: "Pedido em processamento", INTENT_CLASSIFIED: "Intenção identificada", TOOL_STARTED: "Ferramenta iniciada", TOOL_COMPLETED: "Ferramenta concluída", TOOL_RESULT_REUSED: "Resultado anterior reaproveitado", TOOL_FAILED: "Falha na ferramenta", WORKFLOW_COMPLETED: "Workflow concluído", WORKFLOW_FAILED: "Falha no workflow", DOCUMENT_EXTRACTED: "Documento processado", DOCUMENT_REJECTED: "Documento rejeitado", DOCUMENT_EXTRACTION_FAILED: "Falha na extração", DEPENDENCY_WAITING: "Aguardando dependência", DEMONSTRATION_STARTED: "Cenário iniciado", RAG_RETRIEVAL_COMPLETED: "Fontes recuperadas", VALIDATION_COMPLETED: "Validação concluída", MISSING_INFORMATION: "Complementação necessária", SECURITY_ALERT: "Alerta de segurança", DRAFT_GENERATED: "Minuta gerada", HUMAN_REVIEW_REQUIRED: "Aguardando aprovação humana", HUMAN_REVIEW_APPROVED: "Aprovação humana registrada", HUMAN_REVIEW_REJECTED: "Reprovação humana registrada", RESPONSE_RELEASED: "Resposta liberada ao cidadão", RECOVERY_ATTEMPT: "Tentativa de recuperação" };
const NOMES_ETAPAS: Record<string, string> = {
  classificar_solicitacao: "Classificar solicitação", extrair_documento: "Processar documentos", transcrever_audio: "Transcrever áudio",
  validar_dados: "Validar dados", verificar_duplicidade: "Conferir duplicidades", identificar_pendencias: "Conferir pendências",
  buscar_acervo: "Recuperar fontes no RAG", consultar_regras: "Consultar regras", simular_previdencia: "Calcular simulação",
  gerar_minuta_individual: "Gerar minuta individual", encaminhar_revisao: "Encaminhar à supervisão",
  ...Object.fromEntries(FERRAMENTAS.map((f) => [f.codigo, `${f.codigo} · ${f.nome}`])),
};
const NOMES_ESTADOS: Record<string, string> = { concluida: "Concluída", reaproveitada: "Reaproveitada", executando: "Em execução", falha: "Falha registrada", planejada: "Planejada", nao_executada: "Não executada" };
const SITUACOES: Record<string, string> = { RECEBIDA: "Recebida", EM_PROCESSAMENTO: "Em processamento", AGUARDANDO_REVISAO: "Aguardando aprovação humana", AGUARDANDO_COMPLEMENTACAO: "Aguardando complementação", EM_CORRECAO: "Em correção", REPROVADA: "Reprovada pelo gestor", RESPONDIDA: "Resposta aprovada e liberada", ERRO_PROCESSAMENTO: "Erro no processamento" };
const CATEGORIAS_SEGURANCA: Record<string, string> = { prompt_injection: "Tentativas de prompt injection", acesso_indevido: "Acessos indevidos", acessos_negados: "Acessos negados", documentos_rejeitados: "Documentos rejeitados", ferramentas_bloqueadas: "Ferramentas bloqueadas", falhas_autenticacao: "Falhas de autenticação", autenticacao: "Falhas de autenticação", erros_processamento: "Erros de processamento", processamento: "Erros de processamento", incidentes: "Incidentes registrados", outros: "Outros alertas registrados" };
function estadoFerramenta(eventos: EventoAI[], codigo: string, rodando: boolean, planejada = false) {
  const ultimo = eventos.filter((e) => e.ferramenta === codigo && ["TOOL_STARTED", "TOOL_COMPLETED", "TOOL_FAILED", "WORKFLOW_COMPLETED", "WORKFLOW_FAILED", "TOOL_RESULT_REUSED", "RECOVERY_ATTEMPT"].includes(e.tipo)).at(-1);
  if (!ultimo) return planejada ? "planejada" : "inativa";
  if (ultimo.tipo.includes("FAILED")) return "falha";
  if (ultimo.tipo === "TOOL_STARTED" || ultimo.tipo === "RECOVERY_ATTEMPT") return rodando ? "executando" : "interrompida";
  if (ultimo.tipo === "TOOL_RESULT_REUSED") return "reaproveitada";
  return "concluida";
}

export function IntelligenceCommandCenter() {
  const [params, setParams] = useSearchParams();
  const solicitacaoNaUrl = params.get("solicitacao");
  const q = useQuery({ queryKey: solicitacaoNaUrl ? ["command-center", solicitacaoNaUrl] : ["command-center"],
    queryFn: () => api<Snapshot>(`/agente/command-center${solicitacaoNaUrl ? `?solicitacao_id=${encodeURIComponent(solicitacaoNaUrl)}` : ""}`), refetchInterval: 8000 });
  const [eventos, setEventos] = useState<EventoAI[]>([]); const [conexao, setConexao] = useState("Conectando");
  const [streamHabilitado, setStreamHabilitado] = useState(false);
  const cursor = useRef("0"); const [selecao, setSelecao] = useState("atual"); const [ferramenta, setFerramenta] = useState("");
  const cursorInicializado = useRef(false);
  const [escuro, setEscuro] = useState(true); const [agora, setAgora] = useState(Date.now()); const painel = useRef<HTMLDivElement>(null);
  const [telaCheia, setTelaCheia] = useState(false); const [avisoTelaCheia, setAvisoTelaCheia] = useState("");
  const [todasFontes, setTodasFontes] = useState(false);
  const execucao = solicitacaoNaUrl ? q.data?.execucoes.find((e) => solicitacaoNaUrl === e.solicitacao_id)
    : q.data?.execucoes.find((e) => e.id === selecao)
    ?? (selecao === "atual" ? q.data?.execucoes.find((e) => e.situacao === "executando") : undefined)
    ?? q.data?.execucoes[0];
  const historico = useQuery({ queryKey: ["command-center-historico", execucao?.id], enabled: Boolean(execucao),
    queryFn: ({ signal }) => recuperarHistorico(execucao!, signal), staleTime: 30000, retry: 1 });
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { const atualizar = () => setTelaCheia(document.fullscreenElement === painel.current); document.addEventListener("fullscreenchange", atualizar); return () => document.removeEventListener("fullscreenchange", atualizar); }, []);
  useEffect(() => { setTodasFontes(false); setFerramenta(""); }, [execucao?.id]);
  useEffect(() => { if (q.data) { setEventos((ant) => mesclarEventos(ant, q.data.eventos)); if (!cursorInicializado.current) { cursor.current = q.data.cursor; cursorInicializado.current = true; } setStreamHabilitado(true); } }, [q.data]);
  useEffect(() => {
    if (!streamHabilitado) return;
    const abort = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined; let tentativa = 0;
    const conectar = async () => {
      try {
        setConexao(tentativa ? "Reconectando" : "Conectando");
        await acompanharEventos(cursor.current, abort.signal, (e) => { tentativa = 0; if (BigInt(e.id) > BigInt(cursor.current)) cursor.current = e.id; setEventos((ant) => mesclarEventos(ant, [e])); }, () => setConexao("Conectado"));
      } catch { if (abort.signal.aborted) return; }
      if (!abort.signal.aborted) { setConexao("Reconectando"); timer = setTimeout(() => { void conectar(); }, Math.min(15000, 1000 * 2 ** tentativa++)); }
    };
    void conectar(); return () => { abort.abort(); if (timer) clearTimeout(timer); };
  }, [streamHabilitado]);
  if (q.isLoading) return <Carregando texto="Conectando ao MTPREV.AI…" />;
  if (q.isError || !q.data) return <Alerta tipo="erro">{mensagemErro(q.error)}</Alerta>;
  const s = q.data;
  const proximaTentativa = execucao?.solicitacao_id ? s.execucoes.filter((e) => e.solicitacao_id === execucao.solicitacao_id && Date.parse(e.inicio) > Date.parse(execucao.inicio)).sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio))[0]?.inicio : undefined;
  const eventosAtuais = execucao ? eventosDaExecucao(eventos, execucao, proximaTentativa) : [];
  const evs = mesclarEventos(execucao ? eventosDaExecucao(historico.data?.eventos ?? [], execucao, proximaTentativa) : [], eventosAtuais);
  const visiveis = evs.filter((e) => !ferramenta || e.ferramenta === ferramenta);
  const ativo = execucao?.situacao === "executando";
  const etapas = resumirEtapas(execucao?.plano ?? [], evs, ativo);
  const concluidas = etapas.filter((e) => e.estado === "concluida" || e.estado === "reaproveitada").length;
  const intencao = evs.filter((e) => e.tipo === "INTENT_CLASSIFIED").at(-1);
  const fontes = [...new Map(evs.flatMap((e) => e.fontes ?? []).map((f) => [f.versao_id + ":" + f.pagina, f])).values()];
  const pendencias = [...new Set(evs.flatMap((e) => Array.isArray(e.pendencias) ? e.pendencias : []))];
  const duracao = execucao ? (execucao.duracao_ms ?? Math.max(0, agora - Date.parse(execucao.inicio))) / 1000 : null;
  const alertas = eventos.filter((e) => e.tipo === "SECURITY_ALERT" || e.tipo.endsWith("FAILED") || e.tipo === "DOCUMENT_REJECTED");
  const decisoes = evs.filter((e) => e.tipo.startsWith("HUMAN_REVIEW") || e.tipo === "RESPONSE_RELEASED" || e.tipo === "DRAFT_GENERATED");
  const jobs = s.workflows.filter((j) => j.execucao_id === execucao?.id);
  const estadoPedido = evs.filter((e) => ["REQUEST_RECEIVED", "HUMAN_REVIEW_REQUIRED", "HUMAN_REVIEW_APPROVED", "HUMAN_REVIEW_REJECTED", "MISSING_INFORMATION", "RESPONSE_RELEASED"].includes(e.tipo) && typeof e.estado === "string").at(-1)?.estado;
  const documentos = evs.filter((e) => e.tipo === "DOCUMENT_EXTRACTED");
  const resultadosFerramentas = [...new Map(evs.filter((e) => ["WORKFLOW_COMPLETED", "TOOL_RESULT_REUSED"].includes(e.tipo) && e.ferramenta && /^MTP0[1-5]$/.test(e.ferramenta) && e.resultado).map((e) => [e.ferramenta!, e])).values()];
  const analiseSimulacao = resultadosFerramentas.find((e) => e.ferramenta === "MTP02");
  const calculo = analiseSimulacao?.resultado?.interrompida ? null : analiseSimulacao?.resultado?.calculo;
  const contradicoes = resultadosFerramentas.flatMap((e) => Array.isArray(e.resultado?.contradicoes) ? e.resultado.contradicoes.filter((c): c is { descricao: string; codigo: string } => c != null && typeof c === "object" && typeof c.descricao === "string" && typeof c.codigo === "string").map((c) => ({ ...c, ferramenta: e.ferramenta! })) : []);
  const ferramentasUsadas = new Set(evs.filter((e) => ["TOOL_COMPLETED", "WORKFLOW_COMPLETED", "TOOL_RESULT_REUSED"].includes(e.tipo) && /^MTP0[1-5]$/.test(e.ferramenta ?? "")).map((e) => e.ferramenta));
  const alternarTelaCheia = async () => {
    try {
      setAvisoTelaCheia("");
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (painel.current?.requestFullscreen) await painel.current.requestFullscreen();
      else setAvisoTelaCheia("Este navegador não disponibiliza tela cheia. Use F11 para ampliar a apresentação.");
    } catch { setAvisoTelaCheia("Não foi possível abrir tela cheia. Use F11 para ampliar a apresentação."); }
  };
  return <div ref={painel} className={`ai-center ${escuro ? "ai-dark" : "ai-light"}`}>
    <header className="ai-header"><div><span className="ai-eyebrow"><Zap size={13} />MTPREV.AI · OPERAÇÕES VERIFICÁVEIS</span><h1>Intelligence Command Center</h1><p>Central de Inteligência Artificial em Tempo Real</p></div><div className="ai-toolbar"><span className={`ai-connection ${conexao === "Conectado" ? "ok" : ""}`}><Radio size={14} />{conexao}</span><button aria-label="Alternar tema da central" onClick={() => setEscuro(!escuro)}>{escuro ? <Sun size={18} /> : <Moon size={18} />}</button><button aria-label={telaCheia ? "Sair da tela cheia" : "Abrir central em tela cheia"} onClick={() => void alternarTelaCheia()}>{telaCheia ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button></div></header>
    {avisoTelaCheia && <p className="ai-history-status" role="status">{avisoTelaCheia}</p>}
    {solicitacaoNaUrl && !execucao && <p className="ai-history-status" role="status">Nenhuma execução registrada para a solicitação informada. <Link to={`/painel/solicitacoes/${encodeURIComponent(solicitacaoNaUrl)}`}>Abrir o pedido</Link></p>}
    <section className="ai-current" aria-label="Solicitação acompanhada"><div><span className="ai-eyebrow">PROTOCOLO EM FOCO</span><strong>{execucao?.protocolo ?? (execucao ? "Execução gerencial" : "Sem execução registrada")}</strong><p>{intencao?.intencao ?? "Classificação ainda não registrada nesta execução"}</p></div><label>Execução<select aria-label="Selecionar execução" value={params.has("solicitacao") ? execucao?.id ?? "atual" : selecao} onChange={(e) => { setSelecao(e.target.value); setParams({}); setFerramenta(""); }}>{[<option key="atual" value="atual">Mais recente / em processamento</option>, ...s.execucoes.map((e) => <option key={e.id} value={e.id}>{e.protocolo ?? "Relatório"} · {e.situacao} · {dataHora(e.inicio)}</option>)]}</select></label><div className="ai-state"><span className={ativo ? "ai-active-dot" : "ai-idle-dot"} />{estadoPedido ? SITUACOES[estadoPedido] ?? estadoPedido : ativo ? "Em processamento" : execucao?.situacao ?? "Aguardando demanda"}<small><Clock3 size={13} />{duracao == null ? "—" : `${duracao.toFixed(1)} s`} · tentativa {execucao?.tentativa ?? "—"}</small><small>Execução {execucao?.situacao ?? "não iniciada"}</small></div></section>
    {historico.isPending && execucao && <p className="ai-history-status" role="status">Recuperando eventos persistidos desta execução…</p>}
    {historico.isError && <p className="ai-history-status error" role="alert">Não foi possível recuperar o histórico: {mensagemErro(historico.error)} <button onClick={() => void historico.refetch()}>Tentar novamente</button></p>}
    {historico.data?.truncado && <p className="ai-history-status">A janela desta execução foi limitada para manter a transmissão estável. Consulte a <Link to="/painel/auditoria">Auditoria</Link> para a trilha completa.</p>}
    <div className="ai-main-grid"><section className="ai-panel ai-map"><div className="ai-panel-heading"><h2><Bot size={16} />Orquestração de ferramentas</h2><span>{ativo ? "Execução em andamento" : "Histórico real / aguardando nova execução"}</span></div>
      <svg viewBox="0 0 1000 555" role="img" aria-label="MTPREV.AI e as cinco ferramentas especializadas"><defs><pattern id="ai-grid" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="currentColor" opacity=".14" /></pattern><radialGradient id="ai-glow"><stop stopColor="#26c7a5" stopOpacity=".17" /><stop offset="1" stopColor="#26c7a5" stopOpacity="0" /></radialGradient></defs><rect width="1000" height="555" fill="url(#ai-grid)" /><circle cx="500" cy="250" r="210" fill="url(#ai-glow)" />
        {FERRAMENTAS.map((f) => <path key={f.codigo} className={`ai-edge ${estadoFerramenta(evs, f.codigo, ativo, execucao?.plano?.includes(f.codigo))}`} d={`M500 250 Q${f.x} 250 ${f.x} ${f.y}`} />)}
        <g className={`ai-brain ${ativo ? "running" : ""}`}><rect x="381" y="192" width="238" height="116" rx="25" /><text x="500" y="227" className="ai-node-kicker">AGENTE ORQUESTRADOR</text><text x="500" y="261" className="ai-brain-name">MTPREV.AI</text><text x="500" y="286" className="ai-node-label">contexto · ferramentas · supervisão</text></g>
        {FERRAMENTAS.map((f) => { const estado = estadoFerramenta(evs, f.codigo, ativo, execucao?.plano?.includes(f.codigo)); return <g key={f.codigo} tabIndex={0} role="button" aria-label={`Filtrar eventos de ${f.codigo} ${f.nome}`} className={`ai-tool ${estado} ${ferramenta === f.codigo ? "selected" : ""}`} onClick={() => setFerramenta(ferramenta === f.codigo ? "" : f.codigo)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFerramenta(ferramenta === f.codigo ? "" : f.codigo); } }}><rect x={f.x-128} y={f.y-45} width="256" height="90" rx="16" /><circle cx={f.x-105} cy={f.y-22} r="4" /><text x={f.x} y={f.y-14} className="ai-tool-code">{f.codigo}</text><text x={f.x} y={f.y+7} className="ai-tool-name">{f.nome}</text><text x={f.x} y={f.y+29} className="ai-node-label">{estado === "inativa" ? "Não acionada nesta demanda" : NOMES_ESTADOS[estado] ?? estado}</text></g>; })}
      </svg><p className="ai-caption">Conexões animadas somente durante chamadas reais. Clique em uma ferramenta para filtrar os eventos.</p></section>
      <section className="ai-panel ai-timeline">
        <div className="ai-panel-heading"><h2><Activity size={16} />Eventos do agente</h2><button onClick={() => setFerramenta("")}>{ferramenta || "Todos"}</button></div>
        <ol aria-live="polite" aria-label="Eventos reais do agente">{visiveis.slice(-60).reverse().map((e) => <li key={e.id} className={e.tipo.includes("FAILED") || e.tipo === "SECURITY_ALERT" || e.tipo === "DOCUMENT_REJECTED" ? "error" : ""}>
          <span className="ai-event-dot" /><time dateTime={e.horario} title={dataHora(e.horario)}>{new Date(e.horario).toLocaleTimeString("pt-BR", { timeZone: "America/Cuiaba" })}</time><strong>{ROTULOS[e.tipo] ?? e.tipo}</strong>
          <p>{e.ferramenta ?? e.estado ?? e.workflow as string ?? "Operação registrada"}{e.duracao_ms != null ? ` · ${e.duracao_ms} ms` : ""}</p>
          {e.erro != null && <small className="ai-event-error">Erro: {String(e.erro)}</small>}
          {e.execucao_n8n != null && <small className="ai-event-trace">n8n #{String(e.execucao_n8n)}</small>}
          {e.resultado && <details><summary>Resultado autorizado</summary><pre>{JSON.stringify(e.resultado, null, 2)}</pre></details>}
        </li>)}</ol>
        {!visiveis.length && (!execucao || !historico.isPending) && <p className="ai-empty">Nenhum evento registrado para esta execução{ferramenta ? ` de ${ferramenta}` : ""}. Os registros anteriores à implantação não são recriados.</p>}
        <p className="ai-caption">Tentativa {execucao?.tentativa ?? "—"} · horários de Cuiabá · {evs.length} evento(s) recuperado(s). O histórico é carregado do PostgreSQL.</p>
      </section></div>
    <div className="ai-metrics"><article><FileCheck2 size={20} /><span>Documentos processados</span><strong>{s.documentos_processados}</strong><small>Total persistido · {documentos.length} evento(s) documental(is) nesta tentativa</small></article><article><CheckCircle2 size={20} /><span>Ferramentas nesta demanda</span><strong>{ferramentasUsadas.size}</strong><small>{jobs.reduce((total, j) => total + j.workflows.filter((w) => w.execucao_n8n).length, 0)} sub-workflow(s) n8n confirmado(s) nesta tentativa</small></article><article><Fingerprint size={20} /><span>Fontes rastreáveis</span><strong>{fontes.length}</strong><small>Documento, página e versão</small></article><article><Zap size={20} /><span>Tokens do backend</span><strong>{execucao?.tokens_entrada == null ? "—" : (execucao.tokens_entrada + (execucao.tokens_saida ?? 0)).toLocaleString("pt-BR")}</strong><small>{execucao?.custo_estimado_usd == null ? "Métrica do provedor indisponível" : `Estimativa: US$ ${execucao.custo_estimado_usd.toFixed(6)}`}</small><small>Consumo do Agent n8n não agregado</small></article></div>
    <div className="ai-metrics ai-operational" aria-label="Indicadores operacionais persistidos">
      <article><span>Pendências abertas</span><strong>{s.indicadores?.pendencias_abertas ?? "—"}</strong><small>Pedidos aguardando complementação ou conferência</small></article>
      <article><span>Aguardando revisão</span><strong>{s.indicadores?.aguardando_revisao ?? "—"}</strong><small>Respostas individuais sem liberação</small></article>
      <article><span>Respostas aprovadas</span><strong>{s.indicadores?.respostas_aprovadas ?? "—"}</strong><small>Versões aprovadas e vigentes</small></article>
      <article><span>Taxa de falhas</span><strong>{s.indicadores?.taxa_falhas == null ? "—" : `${(s.indicadores.taxa_falhas * 100).toFixed(1)}%`}</strong><small>Calculada sobre as chamadas registradas</small></article>
    </div>
    <div className="ai-execution-grid">
      <section className="ai-panel ai-stages"><div className="ai-panel-heading"><h2><ListChecks size={16} />Etapas da execução</h2><span>{concluidas} de {etapas.length} etapa(s) confirmada(s)</span></div>
        {etapas.length > 0 && <div className="ai-stage-summary"><span>{concluidas} concluída(s) / reaproveitada(s)</span><span>Etapas pendentes: {etapas.filter((e) => e.estado === "planejada").length}</span><span>{etapas.filter((e) => e.estado === "executando").length} em processamento</span>{etapas.some((e) => e.estado === "nao_executada") && <span>{etapas.filter((e) => e.estado === "nao_executada").length} não executada(s)</span>}</div>}
        {etapas.length ? <ol>{etapas.map((etapa) => <li key={etapa.ferramenta} className={etapa.estado}><span className="ai-stage-dot" /><button onClick={() => setFerramenta(ferramenta === etapa.ferramenta ? "" : etapa.ferramenta)} aria-label={`Filtrar eventos da etapa ${NOMES_ETAPAS[etapa.ferramenta] ?? etapa.ferramenta}`}>{NOMES_ETAPAS[etapa.ferramenta] ?? etapa.ferramenta}</button><small>{NOMES_ESTADOS[etapa.estado]}{etapa.previstas > 1 ? ` · ${etapa.concluidas}/${etapa.previstas}` : ""}</small></li>)}</ol> : <p className="ai-empty">O plano ainda não foi persistido nesta execução.</p>}
        <p className="ai-caption">O plano mostra etapas previstas. Somente eventos concluídos ou resultados reaproveitados confirmam sua conclusão; etapas condicionais podem não ser executadas.</p>
      </section>
      <section className="ai-panel ai-workflows"><div className="ai-panel-heading"><h2>Workflows e resultados</h2><span>Rastreabilidade desta tentativa</span></div>
        {jobs.length ? jobs.map((j) => <article className="ai-source" key={j.id}><strong>{NOMES_ETAPAS[j.ferramenta] ?? j.ferramenta} · {j.situacao}</strong><p>{j.tentativas} tentativa(s) · job {j.id.slice(0, 8)}</p>{j.workflows.filter((w) => w.execucao_n8n).map((w) => <small className="ai-workflow-trace" key={w.execucao_n8n}>n8n #{w.execucao_n8n}{w.orquestrador_n8n ? ` · orquestrador #${w.orquestrador_n8n}` : ""}</small>)}{!j.workflows.length && <small>{j.situacao === "concluida" ? "Resultado concluído pelo backend Python" : "Aguardando confirmação da execução"}</small>}</article>) : <p className="ai-empty">Nenhum job vinculado a esta tentativa. Resultados reaproveitados permanecem identificados nos eventos.</p>}
        {resultadosFerramentas.length > 0 && <div className="ai-validation"><h3>Conferência determinística</h3>
          {resultadosFerramentas.filter((e) => e.resultado?.interrompida).map((e) => <p className="ai-validation-blocked" key={e.id}>{e.ferramenta}: análise interrompida para complementação ou conferência humana.</p>)}
          {contradicoes.map((c) => <p className="ai-validation-blocked" key={`${c.ferramenta}:${c.codigo}:${c.descricao}`}><strong>{c.ferramenta}</strong> · {c.descricao}</p>)}
          {resultadosFerramentas.map((e) => Array.isArray(e.resultado?.dependencias) && e.resultado.dependencias.length > 0 ? <p key={e.id}>{e.ferramenta} verificou os resultados de {e.resultado.dependencias.filter((d): d is { ferramenta: string } => d != null && typeof d === "object" && typeof d.ferramenta === "string").map((d) => d.ferramenta).join(", ")} antes de prosseguir.</p> : null)}
          {!contradicoes.length && !resultadosFerramentas.some((e) => e.resultado?.interrompida) && <p>Nenhuma contradição ou interrupção declarada nos resultados recebidos. A revisão do gestor permanece obrigatória.</p>}
        </div>}
        {calculo != null && <details className="ai-calculation"><summary>Resultado da simulação validada pelo Python</summary><pre>{JSON.stringify(calculo, null, 2)}</pre></details>}
      </section>
    </div>
    <div className="ai-bottom-grid"><section className="ai-panel"><div className="ai-panel-heading"><h2>Fontes institucionais</h2><span>RAG controlado</span></div>{fontes.length ? <><div className="ai-sources-list">{fontes.slice(0, todasFontes ? fontes.length : 8).map((f) => <article className="ai-source" key={f.versao_id+":"+f.pagina}><strong>{f.titulo}</strong><p>{f.identificador} · página {f.pagina ?? "não informada"} · versão {f.versao}</p><small>Hash {f.hash.slice(0, 16)}…</small>{f.url && /^https?:\/\//i.test(f.url) && <a href={f.url} target="_blank" rel="noreferrer">Fonte oficial <ArrowUpRight size={12} /></a>}</article>)}</div>{fontes.length > 8 && <button className="ai-expand-sources" onClick={() => setTodasFontes(!todasFontes)}>{todasFontes ? "Recolher fontes" : `Mostrar todas as ${fontes.length} fontes`}</button>}</> : <p className="ai-empty">Nenhuma recuperação de fontes registrada nesta tentativa.</p>}</section>
      <section className="ai-panel"><div className="ai-panel-heading"><h2>Resultados e supervisão</h2><span>Decisão humana obrigatória</span></div>{pendencias.length > 0 && <div className="ai-pending"><strong>Complementações identificadas</strong><ul>{pendencias.map((p) => <li key={p}>{p}</li>)}</ul></div>}{decisoes.slice(-6).map((e) => <article className="ai-source" key={e.id}><strong>{ROTULOS[e.tipo]}</strong><p>{e.estado ?? "Versão registrada"} · {dataHora(e.horario)}</p></article>)}{execucao?.solicitacao_id && <Link className="ai-review-link" to={`/painel/solicitacoes/${execucao.solicitacao_id}`}>Abrir pedido e revisão humana <ArrowUpRight size={15} /></Link>}<p className="ai-caption">O agente prepara análises e minutas. A liberação continua exclusiva do gestor.</p></section>
      <section className="ai-panel"><div className="ai-panel-heading"><h2><ShieldCheck size={16} />Central de segurança</h2><span>{alertas.length} evento(s) na janela</span></div><div className="ai-security-stats"><span>{s.documentos_rejeitados} documento(s) rejeitado(s)</span><span>{s.seguranca.length} operação(ões) com falha na trilha recente</span></div>
        {s.seguranca_categorias && <dl className="ai-security-categories">{Object.entries(s.seguranca_categorias).map(([categoria, total]) => <div key={categoria}><dt>{CATEGORIAS_SEGURANCA[categoria] ?? categoria.replaceAll("_", " ")}</dt><dd>{total}</dd></div>)}</dl>}
        {alertas.slice(-4).reverse().map((e) => <p className="ai-alert" key={e.id}>{ROTULOS[e.tipo] ?? e.tipo} · {dataHora(e.horario)}</p>)}{s.seguranca.slice(0, 3).map((e) => <p className="ai-alert" key={e.id}>{e.acao} · {dataHora(e.horario)}</p>)}<p className="ai-caption">Instruções em documentos são conteúdo não confiável. Os controles reduzem riscos e não representam imunidade a ataques.</p></section></div>
    <section className="ai-panel ai-performance"><div className="ai-panel-heading"><h2>Desempenho verificável</h2><span>Calculado sobre chamadas registradas no backend</span></div><div className="ai-table-wrap"><table><thead><tr><th>Ferramenta</th><th>Chamadas</th><th>Sucesso</th><th>Falhas</th><th>Taxa de falhas</th><th>Sem desfecho</th><th>Tempo médio</th></tr></thead><tbody>{s.metricas.map((m) => <tr key={m.ferramenta}><td>{m.ferramenta}</td><td>{m.execucoes}</td><td>{(m.taxa_sucesso*100).toFixed(1)}%</td><td>{m.falhas}</td><td>{m.execucoes ? `${(m.falhas / m.execucoes * 100).toFixed(1)}%` : "—"}</td><td title="Chamadas iniciadas sem conclusão ou falha registrada">{Math.max(0, m.execucoes - m.sucessos - m.falhas)}</td><td>{m.tempo_medio_ms == null ? "—" : `${m.tempo_medio_ms.toFixed(0)} ms`}</td></tr>)}</tbody></table></div>{!s.metricas.length && <p className="ai-empty">Nenhuma chamada de ferramenta registrada.</p>}</section>
    <ApresentacaoAI solicitacaoId={execucao?.solicitacao_id} />
    <OperacoesAI solicitacaoId={execucao?.solicitacao_id} />
    <footer className="ai-footer"><span>PostgreSQL {s.disponibilidade.postgresql} · SSE {conexao} · n8n {s.disponibilidade.n8n}{s.gerado_em ? ` · consulta em ${dataHora(s.gerado_em)} (Cuiabá)` : ""}</span><Link to="/painel/aprovacoes">Central de aprovações →</Link></footer>
  </div>;
}
