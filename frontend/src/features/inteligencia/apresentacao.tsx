import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AudioLines, BookOpen, CheckCheck, FileWarning, Layers3, Play, RotateCcw, ShieldAlert } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { api, mensagemErro } from "@/lib/api";
import { dataHora } from "@/lib/utils";
import "./apresentacao.css";

interface Demo { id: string; cenario: number; titulo: string; estado: string; tentativas: number; solicitacao_id: string | null;
  protocolo: string | null; situacao_pedido: string | null; resultado: Record<string, unknown>; falha_controlada_ocorreu: boolean;
  pode_complementar: boolean; criado_em: string; atualizado_em: string }
interface Catalogo { habilitado: boolean; cenarios: { id: number; titulo: string; descricao: string; disponivel: boolean }[]; execucoes: Demo[]; conta_cidadao: string }
const ICONES = [BookOpen, Layers3, AudioLines, FileWarning, ShieldAlert, RotateCcw, CheckCheck];
const ESTADOS: Record<string, string> = { pendente: "Na fila real", executando: "Em execução", falha: "Falha registrada", concluida: "Preparação concluída", pendente_complementacao: "Complementação na fila" };

export function ApresentacaoAI({ solicitacaoId }: { solicitacaoId?: string | null }) {
  const cliente = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const chaves = useRef<Record<number, string>>({});
  const q = useQuery({ queryKey: ["demonstracoes-ai"], queryFn: () => api<Catalogo>("/agente/command-center/demonstracoes"),
    refetchInterval: (consulta) => consulta.state.data?.execucoes.some((d) => ["pendente", "executando", "pendente_complementacao"].includes(d.estado)) ? 1500 : 8000 });
  const executar = useMutation({ mutationFn: async ({ cenario, demo, acao }: { cenario?: number; demo?: Demo; acao?: "retomar" | "complementar" }) => {
    if (demo && acao) return api<Demo>(`/agente/command-center/demonstracoes/${demo.id}/${acao}`, { method: "POST" });
    const codigo = cenario!;
    chaves.current[codigo] ??= crypto.randomUUID();
    const resposta = await api<Demo>("/agente/command-center/demonstracoes", { method: "POST", json: { cenario: codigo, chave_idempotencia: chaves.current[codigo] } });
    delete chaves.current[codigo];
    return resposta;
  }, onSuccess: () => { setMensagem("Cenário registrado. Acompanhe o estado e os eventos reais abaixo.");
    void cliente.invalidateQueries({ queryKey: ["demonstracoes-ai"] }); void cliente.invalidateQueries({ queryKey: ["command-center"] });
  }, onError: (e) => setMensagem(mensagemErro(e)) });
  return <section className="ai-panel ai-presentation" aria-label="Modo apresentação para a banca">
    <div className="ai-panel-heading"><div><span className="ai-eyebrow">AMBIENTE ACADÊMICO · DADOS FICTÍCIOS</span><h2>Modo apresentação para a banca</h2></div>
      <button aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? "Recolher cenários" : "Abrir 7 cenários reais"}</button></div>
    {aberto && <div className="ai-presentation-body"><p>Os cenários criam pedidos fictícios na aplicação. Extração, cálculos, RAG, workflows e eventos são reais. A aprovação continua sendo uma decisão sua, no painel do pedido.</p>
      {q.isError && <p role="alert">Não foi possível consultar os cenários: {mensagemErro(q.error)}</p>}
      {q.data && !q.data.habilitado && <p role="status">Modo banca desabilitado neste ambiente.</p>}
      <div className="ai-scenario-grid">{q.data?.cenarios.map((c) => { const Icone = ICONES[c.id - 1] ?? Play;
        const recente = q.data.execucoes.find((d) => d.cenario === c.id);
        const ocupado = recente && ["pendente", "executando", "pendente_complementacao"].includes(recente.estado);
        return <article key={c.id} className="ai-scenario"><span className="ai-eyebrow"><Icone size={17} />CENÁRIO {String(c.id).padStart(2, "0")}</span><h3>{c.titulo}</h3><p>{c.descricao}</p>
          <button disabled={!q.data.habilitado || !c.disponivel || executar.isPending || Boolean(ocupado)} onClick={() => executar.mutate({ cenario: c.id })}><Play size={13} />{!c.disponivel ? "Configuração de áudio necessária" : ocupado ? "Em andamento" : recente ? "Executar novo cenário" : "Executar cenário"}</button>
        </article>; })}</div>
      {mensagem && <p role="status" className="ai-demo-feedback">{mensagem}</p>}
      {q.data?.execucoes.length === 0 && <p className="ai-empty">Nenhum cenário executado. Os eventos aparecem quando as operações ocorrerem.</p>}
      <div className="ai-demo-runs">{q.data?.execucoes.map((d) => <article key={d.id} className={`ai-demo-run ${d.solicitacao_id === solicitacaoId ? "selected" : ""}`}>
        <div><strong>{String(d.cenario).padStart(2, "0")} · {d.titulo}</strong><span>{ESTADOS[d.estado] ?? d.estado} · tentativa {d.tentativas}</span><small>{d.protocolo ?? "Aguardando registro do protocolo"} · {dataHora(d.atualizado_em)}</small>
          {d.situacao_pedido && <p>Situação do pedido: {d.situacao_pedido.replaceAll("_", " ")}</p>}
          {d.falha_controlada_ocorreu && <p className="ai-demo-flag">Falha induzida registrada · {d.resultado.retomada_confirmada ? "retomada confirmada" : "aguardando retomada"}</p>}
          {d.resultado.mensagem != null && <p role="alert">{String(d.resultado.mensagem)}</p>}
        </div><div className="ai-demo-actions">
          {d.solicitacao_id && <><Link to={`/painel/inteligencia?solicitacao=${d.solicitacao_id}`}>Acompanhar na Central</Link><Link to={`/painel/solicitacoes/${d.solicitacao_id}`}>{d.cenario === 7 ? "Reprovar, editar e aprovar pessoalmente" : "Abrir pedido e revisão"}</Link></>}
          {d.pode_complementar && <button disabled={executar.isPending} onClick={() => executar.mutate({ demo: d, acao: "complementar" })}>Enviar CTC fictícia e reprocessar</button>}
          {d.estado === "falha" && d.tentativas < 3 && <button disabled={executar.isPending} onClick={() => executar.mutate({ demo: d, acao: "retomar" })}>Retomar a mesma demonstração</button>}
        </div></article>)}</div>
      <p className="ai-caption">Cidadão fictício: {q.data?.conta_cidadao ?? "Diego da demonstração"}. Cenário 03 usa fala sintética identificada. Cenário 06 induz uma falha única em um job exclusivo da demonstração. Use o botão de tela cheia no cabeçalho para apresentar no projetor.</p>
    </div>}
  </section>;
}
