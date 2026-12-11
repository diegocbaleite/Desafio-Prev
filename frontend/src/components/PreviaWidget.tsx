import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Brain, ExternalLink, Mic, Send, Square, Trash2, UserRound, Volume2, VolumeX, X, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { RoboMascote } from "@/components/RoboMascote";
import { Alerta, Badge, Button, Textarea } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import type { Conversa, FonteChat, Mensagem, Troca } from "@/lib/tipos";
import { cn, dataHora } from "@/lib/utils";

const APRESENTACAO =
  "Olá! Sou o TchapIA, assistente virtual do MTPrev Digital (protótipo acadêmico). Respondo com base em fontes institucionais e não tomo decisões sobre casos individuais. Como posso ajudar?";

/** Leitura em voz alta com controle de parada: guarda qual mensagem está sendo lida. */
function useLeitura() {
  const [falando, setFalando] = useState<string | null>(null);
  const suportado = typeof window !== "undefined" && "speechSynthesis" in window;

  const parar = useCallback(() => {
    if (suportado) window.speechSynthesis.cancel();
    setFalando(null);
  }, [suportado]);

  const alternar = useCallback(
    (id: string, texto: string) => {
      if (!suportado) return;
      window.speechSynthesis.cancel();
      if (falando === id) {
        setFalando(null);
        return;
      }
      const u = new SpeechSynthesisUtterance(texto.replace(/\[Fonte:[^\]]+\]/g, ""));
      u.lang = "pt-BR";
      // cancel() dispara o fim da leitura anterior: só limpa se ainda for esta mensagem.
      const fim = () => setFalando((f) => (f === id ? null : f));
      u.onend = fim;
      u.onerror = fim;
      setFalando(id);
      window.speechSynthesis.speak(u);
    },
    [falando, suportado],
  );

  useEffect(() => () => {
    if (suportado) window.speechSynthesis.cancel(); // fechar o chat interrompe a leitura
  }, [suportado]);

  return { falando, alternar, parar, suportado };
}

/** Resposta do chat sem login (não gravada no servidor). */
interface RespostaPublica {
  conteudo: string;
  transcricao: string | null;
  intencao: string;
  servico_codigo: string | null;
  fontes: FonteChat[];
  encaminhada_humano: boolean;
  alerta_seguranca: boolean;
  modo_geracao: string | null;
  sugestoes: string[];
  acoes: Troca["acoes"];
}

const CHAVE_VISITANTE = "tchapia-visitante";

function lerVisitante(): Mensagem[] {
  try {
    return JSON.parse(sessionStorage.getItem(CHAVE_VISITANTE) ?? "[]") as Mensagem[];
  } catch {
    return [];
  }
}

function msgLocal(papel: Mensagem["papel"], conteudo: string, extra: Partial<Mensagem> = {}): Mensagem {
  return {
    id: crypto.randomUUID(),
    papel,
    conteudo,
    origem: "texto",
    intencao: null,
    servico_codigo: null,
    fontes: null,
    encaminhada_humano: false,
    alerta_seguranca: false,
    modo_geracao: null,
    criado_em: new Date().toISOString(),
    ...extra,
  };
}

/* Reconhecimento de voz do navegador (Chrome/Edge/Safari). Sem ele, o áudio é gravado e transcrito no servidor. */
type Reconhecedor = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
function criarReconhecedor(): Reconhecedor | null {
  const w = window as unknown as Record<string, (new () => Reconhecedor) | undefined>;
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

type PropsBolha = { m: Mensagem; lendo: boolean; podeLer: boolean; onLer: () => void };

function BolhaMensagem({ m, lendo, podeLer, onLer }: PropsBolha) {
  const usuario = m.papel === "usuario";
  return (
    <li className={cn("flex gap-2", usuario && "flex-row-reverse")}>
      <span className={cn("mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full", usuario ? "bg-mt-verde-escuro text-white" : "bg-mt-azul text-white")} aria-hidden>
        {usuario ? <UserRound className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </span>
      <div className={cn("max-w-[85%] rounded-xl px-3 py-2 text-sm", usuario ? "bg-mt-verde-escuro text-white" : "border border-mt-borda bg-white text-mt-texto")}>
        <p className="sr-only">{usuario ? "Você disse:" : "TchapIA respondeu:"}</p>
        <p className="whitespace-pre-line">{m.conteudo}</p>
        {m.origem === "audio" && <p className="mt-1 text-xs opacity-80">(transcrito de áudio)</p>}
        {!usuario && (
          <>
            {!!m.fontes?.length && (
              <div className="mt-2 border-t border-mt-borda pt-2">
                <p className="text-xs font-bold text-mt-azul">Fontes consultadas</p>
                <ul className="mt-1 space-y-0.5 text-xs">
                  {m.fontes.map((f, i) => (
                    <li key={`${f.identificador}-${i}`}>
                      {f.url ? (
                        <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-mt-azul underline">
                          {f.titulo}
                          {f.pagina ? `, p. ${f.pagina}` : ""} <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      ) : (
                        <span>
                          {f.titulo}
                          {f.pagina ? `, p. ${f.pagina}` : ""}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {m.encaminhada_humano && <Badge tom="amarelo">Encaminhado à equipe</Badge>}
              {m.alerta_seguranca && <Badge tom="vermelho">Solicitação recusada por segurança</Badge>}
              {m.modo_geracao && <Badge tom="neutro">modo: {m.modo_geracao}</Badge>}
              {podeLer && (
                <button
                  className={cn("inline-flex items-center gap-1 text-xs hover:underline", lendo ? "font-bold text-red-700" : "text-mt-azul")}
                  onClick={onLer}
                  aria-label={lendo ? "Parar a leitura desta resposta" : "Ouvir esta resposta"}
                  aria-pressed={lendo}
                >
                  {lendo ? <VolumeX className="h-3.5 w-3.5" aria-hidden /> : <Volume2 className="h-3.5 w-3.5" aria-hidden />}
                  {lendo ? "Parar" : "Ouvir"}
                </button>
              )}
            </div>
          </>
        )}
        <p className="mt-1 text-[10px] opacity-70">{dataHora(m.criado_em)}</p>
      </div>
    </li>
  );
}

export function ChatPrevia({ compacto = false }: { compacto?: boolean }) {
  const { usuario } = useAuth();
  const qc = useQueryClient();
  const [conversaId, setConversaId] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [acoes, setAcoes] = useState<Troca["acoes"]>([]);
  const [perfil, setPerfil] = useState<Troca["perfil"]>([]);
  const [gravando, setGravando] = useState(false);
  const [visitante, setVisitante] = useState<Mensagem[]>(lerVisitante);
  const [sugestoesResp, setSugestoesResp] = useState<string[]>([]);
  const gravador = useRef<MediaRecorder | null>(null);
  const reconhecedor = useRef<Reconhecedor | null>(null);
  const ditado = useRef("");
  const fim = useRef<HTMLDivElement>(null);
  const leitura = useLeitura();

  useEffect(() => {
    sessionStorage.setItem(CHAVE_VISITANTE, JSON.stringify(visitante.slice(-40)));
  }, [visitante]);

  const conversas = useQuery({ queryKey: ["conversas"], queryFn: () => api<Conversa[]>("/chat/conversas"), enabled: !!usuario });
  const sugestoes = useQuery({ queryKey: ["sugestoes"], queryFn: () => api<{ sugestoes: string[] }>("/chat/sugestoes") });
  const ativa = conversas.data?.find((c) => c.id === conversaId) ?? null;
  const mensagens = useQuery({
    queryKey: ["mensagens", conversaId],
    queryFn: () => api<Mensagem[]>(`/chat/conversas/${conversaId}/mensagens`),
    enabled: !!conversaId,
  });

  useEffect(() => {
    if (!conversaId && conversas.data) {
      const aberta = conversas.data.find((c) => c.ativa);
      if (aberta) setConversaId(aberta.id);
    }
  }, [conversas.data, conversaId]);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "end" });
  }, [mensagens.data?.length, visitante.length]);

  async function garantirConversa(): Promise<string> {
    if (conversaId && ativa?.ativa !== false) return conversaId;
    const c = await api<Conversa>("/chat/conversas", { method: "POST" });
    setConversaId(c.id);
    await qc.invalidateQueries({ queryKey: ["conversas"] });
    return c.id;
  }

  type Entrada = { texto?: string; audio?: Blob; origem?: "texto" | "audio" };

  async function enviarVisitante(entrada: Entrada): Promise<void> {
    const origem = entrada.audio ? "audio" : (entrada.origem ?? "texto");
    const anteriores = visitante.filter((m) => m.papel === "usuario").slice(-6).map((m) => m.conteudo);
    let r: RespostaPublica;
    if (entrada.audio) {
      const fd = new FormData();
      fd.append("arquivo", entrada.audio, "mensagem.webm");
      anteriores.forEach((a) => fd.append("anteriores", a));
      r = await api<RespostaPublica>("/chat/publico/audio", { method: "POST", form: fd });
    } else {
      r = await api<RespostaPublica>("/chat/publico/mensagens", { method: "POST", json: { conteudo: entrada.texto, origem, anteriores } });
    }
    const pergunta = msgLocal("usuario", r.transcricao ?? entrada.texto ?? "", { origem });
    const resposta = msgLocal("assistente", r.conteudo, {
      intencao: r.intencao,
      servico_codigo: r.servico_codigo,
      fontes: r.fontes,
      encaminhada_humano: r.encaminhada_humano,
      alerta_seguranca: r.alerta_seguranca,
      modo_geracao: r.modo_geracao,
    });
    setVisitante((v) => [...v, pergunta, resposta]);
    setAcoes(r.acoes);
    setSugestoesResp(r.sugestoes);
    setPerfil([]); // sem login não há memória de perfil
  }

  const enviar = useMutation({
    mutationFn: async (entrada: Entrada) => {
      if (!usuario) return enviarVisitante(entrada);
      const id = await garantirConversa();
      let t: Troca;
      if (entrada.audio) {
        const fd = new FormData();
        fd.append("arquivo", entrada.audio, "mensagem.webm");
        t = await api<Troca>(`/chat/conversas/${id}/audio`, { method: "POST", form: fd });
      } else {
        t = await api<Troca>(`/chat/conversas/${id}/mensagens`, { method: "POST", json: { conteudo: entrada.texto, origem: entrada.origem ?? "texto" } });
      }
      setAcoes(t.acoes);
      setSugestoesResp(t.sugestoes);
      setPerfil(t.perfil ?? []);
      await qc.invalidateQueries({ queryKey: ["mensagens"] });
    },
    onMutate: () => setErro(null),
    onSuccess: () => setTexto(""),
    onError: (e) => setErro(mensagemErro(e)),
  });

  // Atualiza o cache ANTES de soltar a conversa: senão o efeito de "retomar conversa aberta" a reseleciona
  // a partir da lista antiga, e parece que Encerrar/Excluir não fizeram nada.
  function aposFechar(id: string, excluida: boolean) {
    qc.setQueryData<Conversa[]>(["conversas"], (cs) =>
      excluida ? cs?.filter((c) => c.id !== id) : cs?.map((c) => (c.id === id ? { ...c, ativa: false } : c)),
    );
    if (excluida) qc.removeQueries({ queryKey: ["mensagens", id] });
    leitura.parar();
    setConversaId(null);
    setAcoes([]);
    setSugestoesResp([]);
    setPerfil([]);
    setErro(null);
    void qc.invalidateQueries({ queryKey: ["conversas"] });
  }
  const encerrar = useMutation({
    mutationFn: (id: string) => api(`/chat/conversas/${id}/encerrar`, { method: "POST" }).then(() => id),
    onSuccess: (id) => aposFechar(id, false),
    onError: (e) => setErro(mensagemErro(e)),
  });
  const excluir = useMutation({
    mutationFn: (id: string) => api(`/chat/conversas/${id}`, { method: "DELETE" }).then(() => id),
    onSuccess: (id) => aposFechar(id, true),
    onError: (e) => setErro(mensagemErro(e)),
  });

  function limparVisitante() {
    leitura.parar();
    setVisitante([]);
    setAcoes([]);
    setSugestoesResp([]);
    setPerfil([]);
  }

  async function alternarGravacao() {
    if (gravando) {
      reconhecedor.current?.stop();
      gravador.current?.stop();
      return;
    }
    leitura.parar(); // o microfone não deve captar a voz do próprio TchapIA
    // 1º: reconhecimento de voz do navegador — o texto aparece na caixa enquanto você fala.
    const rec = criarReconhecedor();
    if (rec) {
      ditado.current = "";
      rec.lang = "pt-BR";
      rec.interimResults = true;
      rec.continuous = true;
      rec.onresult = (e) => {
        const t = Array.from(e.results, (r) => r[0]?.transcript ?? "").join(" ").replace(/\s+/g, " ").trim();
        ditado.current = t;
        setTexto(t);
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          setErro("Permita o uso do microfone no navegador para falar com o TchapIA, ou digite sua mensagem.");
        } else if (e.error !== "no-speech" && e.error !== "aborted") {
          setErro("Não consegui entender o áudio. Tente de novo ou digite sua mensagem.");
        }
      };
      rec.onend = () => {
        reconhecedor.current = null;
        setGravando(false);
        const t = ditado.current.trim();
        if (t) enviar.mutate({ texto: t, origem: "audio" });
      };
      reconhecedor.current = rec;
      setErro(null);
      rec.start();
      setGravando(true);
      return;
    }
    // 2º: grava e envia para transcrição no servidor.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const partes: Blob[] = [];
      rec.ondataavailable = (e) => partes.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setGravando(false);
        enviar.mutate({ audio: new Blob(partes, { type: rec.mimeType || "audio/webm" }) });
      };
      gravador.current = rec;
      rec.start();
      setGravando(true);
    } catch {
      setErro("Não foi possível acessar o microfone. Verifique a permissão do navegador ou digite sua mensagem.");
    }
  }

  const lista = usuario ? (mensagens.data ?? []) : visitante;
  const chips = lista.length === 0 ? (sugestoes.data?.sugestoes ?? []) : sugestoesResp;
  return (
    <div className={cn("flex flex-col", compacto ? "h-[min(28rem,calc(100dvh-10rem))]" : "h-[70vh]")}>
      <div className="flex items-center justify-between gap-2 border-b border-mt-borda px-3 py-2 text-xs text-mt-suave">
        {usuario ? (
          <span>{ativa ? `Conversa iniciada em ${dataHora(ativa.criado_em)} · expira em ${dataHora(ativa.expira_em)}` : "Nova conversa"}</span>
        ) : (
          <span>
            Sem login: tire dúvidas gerais.{" "}
            <Link to="/entrar" className="font-bold text-mt-azul underline">
              Entre
            </Link>{" "}
            para ver seus protocolos e usar os serviços.
          </span>
        )}
        {!usuario && lista.length > 0 && (
          <Button variante="fantasma" tamanho="p" onClick={limparVisitante} aria-label="Limpar conversa">
            <Trash2 className="h-4 w-4" aria-hidden /> Limpar
          </Button>
        )}
        {usuario && conversaId && (
          <span className="flex gap-1">
            <Button variante="fantasma" tamanho="p" onClick={() => encerrar.mutate(conversaId)} carregando={encerrar.isPending} disabled={excluir.isPending} aria-label="Encerrar conversa">
              <XCircle className="h-4 w-4" aria-hidden /> Encerrar
            </Button>
            <Button variante="fantasma" tamanho="p" onClick={() => confirm("Excluir esta conversa e suas mensagens?") && excluir.mutate(conversaId)} carregando={excluir.isPending} disabled={encerrar.isPending} aria-label="Excluir conversa">
              <Trash2 className="h-4 w-4" aria-hidden /> Excluir
            </Button>
          </span>
        )}
      </div>
      <div className="flex-1 overflow-y-auto bg-mt-fundo p-3" aria-live="polite" aria-busy={enviar.isPending}>
        <ul className="space-y-3">
          <li className="flex gap-2">
            <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-mt-azul text-white" aria-hidden>
              <Bot className="h-4 w-4" />
            </span>
            <div className="max-w-[85%] rounded-xl border border-mt-borda bg-white px-3 py-2 text-sm">{APRESENTACAO}</div>
          </li>
          {lista.map((m) => (
            <BolhaMensagem key={m.id} m={m} lendo={leitura.falando === m.id} podeLer={leitura.suportado} onLer={() => leitura.alternar(m.id, m.conteudo)} />
          ))}
          {enviar.isPending && (
            <li className="text-sm text-mt-suave" role="status">
              TchapIA está consultando as fontes…
            </li>
          )}
        </ul>
        <div ref={fim} />
      </div>
      {erro && <Alerta tipo="erro" className="m-2">{erro}</Alerta>}
      {!!perfil.length && (
        <div className="mx-3 mt-2 rounded-lg border border-mt-verde-escuro/30 bg-emerald-50/60 px-3 py-2">
          <p className="flex items-center gap-1.5 text-xs font-bold text-mt-verde-escuro">
            <Brain className="h-3.5 w-3.5" aria-hidden /> Memória do atendimento
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Dados que o TchapIA já registrou">
            {perfil.map((p) => (
              <li key={p.rotulo} className="rounded-full border border-mt-verde-escuro/40 bg-white px-2 py-0.5 text-xs text-mt-texto">
                <span className="text-mt-suave">{p.rotulo}:</span> <span className="font-semibold">{p.valor}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!acoes.length && (
        <div className="flex flex-wrap gap-2 px-3 pt-2">
          {acoes.map((a) => (
            <Button key={a.link} asChild variante="contorno" tamanho="p">
              <Link to={a.link}>{a.rotulo}</Link>
            </Button>
          ))}
        </div>
      )}
      {!!chips.length && !enviar.isPending && (
        <div className="flex flex-wrap gap-2 px-3 pt-2" aria-label="Sugestões de perguntas">
          {chips.slice(0, compacto ? 3 : 6).map((s) => (
            <button key={s} className="rounded-full border border-mt-verde-escuro px-3 py-1 text-xs text-mt-verde-escuro hover:bg-emerald-50" onClick={() => enviar.mutate({ texto: s })}>
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex items-end gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (texto.trim()) enviar.mutate({ texto: texto.trim() });
        }}
      >
        <label htmlFor={compacto ? "msg-widget" : "msg-pagina"} className="sr-only">
          Mensagem para o TchapIA
        </label>
        <Textarea
          id={compacto ? "msg-widget" : "msg-pagina"}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={4000}
          rows={2}
          className="min-h-0 resize-none"
          placeholder={gravando ? "Pode falar… toque no quadrado para enviar" : "Digite ou toque no microfone para falar"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (texto.trim()) enviar.mutate({ texto: texto.trim() });
            }
          }}
        />
        <Button type="button" variante={gravando ? "perigo" : "contorno"} tamanho="icone" onClick={alternarGravacao} aria-label={gravando ? "Parar gravação e enviar" : "Gravar mensagem de áudio"} aria-pressed={gravando}>
          {gravando ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </Button>
        <Button type="submit" tamanho="icone" carregando={enviar.isPending} aria-label="Enviar mensagem">
          {!enviar.isPending && <Send className="h-4 w-4" />}
        </Button>
      </form>
    </div>
  );
}

export function PreviaWidget() {
  const [aberto, setAberto] = useState(false);
  const local = useLocation();
  if (local.pathname === "/assistente") return null;
  return (
    <div className="fixed bottom-4 right-4 z-40">
      {aberto && (
        <section aria-label="Assistente TchapIA" className="mb-3 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-mt-borda bg-white shadow-2xl">
          <header className="bg-mt-gradiente flex items-center justify-between px-3 py-2 text-white">
            <span className="flex items-center gap-2 font-bold">
              <Bot className="h-5 w-5 text-mt-verde" aria-hidden /> TchapIA
            </span>
            <button onClick={() => setAberto(false)} aria-label="Fechar assistente" className="rounded p-1 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </header>
          <ChatPrevia compacto />
        </section>
      )}
      <div className="group flex items-end justify-end gap-2">
        {!aberto && (
          <span className="pointer-events-none relative mb-10 hidden rounded-2xl rounded-br-sm border border-mt-borda bg-white px-3 py-2 text-sm font-bold text-mt-texto opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100 sm:block">
            Olá! Sou o TchapIA. Posso ajudar?
          </span>
        )}
        <button
          onClick={() => setAberto(!aberto)}
          className="robo-botao relative rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-mt-verde/50"
          aria-expanded={aberto}
          aria-label={aberto ? "Fechar atendimento inteligente" : "Abrir atendimento inteligente (TchapIA)"}
          title={aberto ? "Fechar" : "Atendimento inteligente"}
        >
          <RoboMascote className="h-20 w-20 drop-shadow-lg" />
          {aberto && (
            <span className="absolute -top-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-mt-verde-escuro text-white shadow">
              <X className="h-4 w-4" aria-hidden />
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
