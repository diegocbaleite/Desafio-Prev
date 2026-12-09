import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, ExternalLink, Mic, Send, Square, Trash2, UserRound, Volume2, X, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "@/auth/AuthContext";
import { RoboMascote } from "@/components/RoboMascote";
import { Alerta, Badge, Button, Textarea } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import type { Conversa, Mensagem, Troca } from "@/lib/tipos";
import { cn, dataHora } from "@/lib/utils";

const APRESENTACAO =
  "Olá! Sou o TchapIA, assistente virtual do MTPrev Digital (protótipo acadêmico). Respondo com base em fontes institucionais e não tomo decisões sobre casos individuais. Como posso ajudar?";

function ouvir(texto: string): void {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texto.replace(/\[Fonte:[^\]]+\]/g, ""));
  u.lang = "pt-BR";
  window.speechSynthesis.speak(u);
}

function BolhaMensagem({ m }: { m: Mensagem }) {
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
              <button className="inline-flex items-center gap-1 text-xs text-mt-azul hover:underline" onClick={() => ouvir(m.conteudo)} aria-label="Ouvir esta resposta">
                <Volume2 className="h-3.5 w-3.5" aria-hidden /> Ouvir
              </button>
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
  const [gravando, setGravando] = useState(false);
  const gravador = useRef<MediaRecorder | null>(null);
  const fim = useRef<HTMLDivElement>(null);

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
  }, [mensagens.data?.length]);

  async function garantirConversa(): Promise<string> {
    if (conversaId && ativa?.ativa !== false) return conversaId;
    const c = await api<Conversa>("/chat/conversas", { method: "POST" });
    setConversaId(c.id);
    await qc.invalidateQueries({ queryKey: ["conversas"] });
    return c.id;
  }

  const enviar = useMutation({
    mutationFn: async (entrada: { texto?: string; audio?: Blob }) => {
      const id = await garantirConversa();
      if (entrada.audio) {
        const fd = new FormData();
        fd.append("arquivo", entrada.audio, "mensagem.webm");
        return api<Troca>(`/chat/conversas/${id}/audio`, { method: "POST", form: fd });
      }
      return api<Troca>(`/chat/conversas/${id}/mensagens`, { method: "POST", json: { conteudo: entrada.texto } });
    },
    onMutate: () => setErro(null),
    onSuccess: (t) => {
      setTexto("");
      setAcoes(t.acoes);
      void qc.invalidateQueries({ queryKey: ["mensagens"] });
    },
    onError: (e) => setErro(mensagemErro(e)),
  });

  const encerrar = useMutation({
    mutationFn: () => api(`/chat/conversas/${conversaId}/encerrar`, { method: "POST" }),
    onSuccess: () => {
      setConversaId(null);
      void qc.invalidateQueries({ queryKey: ["conversas"] });
    },
  });
  const excluir = useMutation({
    mutationFn: () => api(`/chat/conversas/${conversaId}`, { method: "DELETE" }),
    onSuccess: () => {
      setConversaId(null);
      void qc.invalidateQueries({ queryKey: ["conversas"] });
    },
  });

  async function alternarGravacao() {
    if (gravando) {
      gravador.current?.stop();
      return;
    }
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

  if (!usuario) {
    return (
      <div className="space-y-3 p-4 text-sm">
        <p>{APRESENTACAO}</p>
        <Alerta tipo="info">Para conversar com o TchapIA e consultar seus protocolos, entre com sua conta (memória isolada por usuário).</Alerta>
        <div className="flex gap-2">
          <Button asChild tamanho="p">
            <Link to="/entrar">Entrar</Link>
          </Button>
          <Button asChild variante="contorno" tamanho="p">
            <Link to="/cadastro">Criar conta</Link>
          </Button>
        </div>
      </div>
    );
  }

  const lista = mensagens.data ?? [];
  return (
    <div className={cn("flex flex-col", compacto ? "h-[28rem]" : "h-[70vh]")}>
      <div className="flex items-center justify-between gap-2 border-b border-mt-borda px-3 py-2 text-xs text-mt-suave">
        <span>{ativa ? `Conversa iniciada em ${dataHora(ativa.criado_em)} · expira em ${dataHora(ativa.expira_em)}` : "Nova conversa"}</span>
        {conversaId && (
          <span className="flex gap-1">
            <Button variante="fantasma" tamanho="p" onClick={() => encerrar.mutate()} aria-label="Encerrar conversa">
              <XCircle className="h-4 w-4" aria-hidden /> Encerrar
            </Button>
            <Button variante="fantasma" tamanho="p" onClick={() => confirm("Excluir esta conversa e suas mensagens?") && excluir.mutate()} aria-label="Excluir conversa">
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
            <BolhaMensagem key={m.id} m={m} />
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
      {!!acoes.length && (
        <div className="flex flex-wrap gap-2 px-3 pt-2">
          {acoes.map((a) => (
            <Button key={a.link} asChild variante="contorno" tamanho="p">
              <Link to={a.link}>{a.rotulo}</Link>
            </Button>
          ))}
        </div>
      )}
      {lista.length === 0 && !!sugestoes.data?.sugestoes.length && (
        <div className="flex flex-wrap gap-2 px-3 pt-2" aria-label="Sugestões de perguntas">
          {sugestoes.data.sugestoes.slice(0, compacto ? 3 : 6).map((s) => (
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
          placeholder="Digite sua pergunta (não informe dados sensíveis desnecessários)"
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
      <div className="flex items-end justify-end gap-2">
        {!aberto && (
          <span className="robo-balao relative mb-10 hidden sm:block rounded-2xl rounded-br-sm border border-mt-borda bg-white px-3 py-2 text-sm font-bold text-mt-texto shadow-lg">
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
