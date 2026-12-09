/**
 * Cliente HTTP da API MTPrev Digital.
 * - Access token SOMENTE em memória (nunca em localStorage).
 * - Refresh token em cookie HttpOnly SameSite=Strict, renovado com o header anti-CSRF X-Requested-With.
 * - Em 401, tenta renovar uma única vez (requisições concorrentes compartilham a mesma renovação).
 */

const BASE = import.meta.env.VITE_API_URL ?? "/api/v1";

let accessToken: string | null = null;
let renovando: Promise<boolean> | null = null;
const ouvintesSessao = new Set<(ativa: boolean) => void>();

export function definirToken(token: string | null): void {
  accessToken = token;
  ouvintesSessao.forEach((f) => f(token !== null));
}

export function aoMudarSessao(f: (ativa: boolean) => void): () => void {
  ouvintesSessao.add(f);
  return () => ouvintesSessao.delete(f);
}

export class ErroApi extends Error {
  constructor(
    public status: number,
    public codigo: string,
    mensagem: string,
    public detalhes?: unknown,
    public correlationId?: string,
  ) {
    super(mensagem);
  }
}

async function renovar(): Promise<boolean> {
  renovando ??= (async () => {
    try {
      const r = await fetch(`${BASE}/auth/refresh`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-Requested-With": "XMLHttpRequest" },
      });
      if (!r.ok) {
        definirToken(null);
        return false;
      }
      const dados = (await r.json()) as { access_token: string };
      definirToken(dados.access_token);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => (renovando = null), 0);
    }
  })();
  return renovando;
}

export async function restaurarSessao(): Promise<boolean> {
  return renovar();
}

type Opcoes = Omit<RequestInit, "body"> & { json?: unknown; form?: FormData; semRenovar?: boolean };

async function erroDe(r: Response): Promise<ErroApi> {
  let corpo: { erro?: { codigo?: string; mensagem?: string; detalhes?: unknown; correlation_id?: string } } = {};
  try {
    corpo = await r.json();
  } catch {
    /* corpo não-JSON */
  }
  const e = corpo.erro ?? {};
  return new ErroApi(r.status, e.codigo ?? "erro", e.mensagem ?? `Falha na requisição (${r.status}).`, e.detalhes, e.correlation_id);
}

export async function requisicao(caminho: string, opcoes: Opcoes = {}): Promise<Response> {
  const { json, form, semRenovar, headers, ...resto } = opcoes;
  const h = new Headers(headers);
  h.set("X-Requested-With", "XMLHttpRequest");
  if (accessToken) h.set("Authorization", `Bearer ${accessToken}`);
  let body: BodyInit | undefined;
  if (json !== undefined) {
    h.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  } else if (form) body = form;
  const r = await fetch(`${BASE}${caminho}`, { ...resto, headers: h, body, credentials: "same-origin" });
  if (r.status === 401 && !semRenovar && accessToken !== null) {
    if (await renovar()) return requisicao(caminho, { ...opcoes, semRenovar: true });
  }
  if (!r.ok) throw await erroDe(r);
  return r;
}

export async function api<T>(caminho: string, opcoes: Opcoes = {}): Promise<T> {
  const r = await requisicao(caminho, opcoes);
  if (r.status === 204) return undefined as T;
  return (await r.json()) as T;
}

/** Download autenticado (o token não vai na URL). */
export async function baixar(caminho: string, nomePadrao: string): Promise<void> {
  const r = await requisicao(caminho);
  const blob = await r.blob();
  const disp = r.headers.get("Content-Disposition") ?? "";
  const nome = /filename="?([^"]+)"?/.exec(disp)?.[1] ?? nomePadrao;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
}

export function mensagemErro(e: unknown): string {
  if (e instanceof ErroApi) {
    const campos = (e.detalhes as { campos?: Record<string, string> } | undefined)?.campos;
    if (campos) return `${e.message} ${Object.entries(campos).map(([k, v]) => `${k}: ${v}`).join("; ")}`;
    return e.message;
  }
  return "Não foi possível concluir a operação. Verifique sua conexão e tente novamente.";
}
