import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, aoMudarSessao, definirToken, restaurarSessao } from "@/lib/api";
import type { Perfil, Usuario } from "@/lib/tipos";

interface Contexto {
  usuario: Usuario | null;
  carregando: boolean;
  entrar: (email: string, senha: string) => Promise<Usuario>;
  sair: () => Promise<void>;
  recarregar: () => Promise<void>;
  pode: (permissao: string) => boolean;
  tem: (perfil: Perfil) => boolean;
}

const Ctx = createContext<Contexto | null>(null);

function aplicarPreferencias(p: Record<string, unknown> | null | undefined): void {
  const raiz = document.documentElement;
  const fonte = typeof p?.tamanho_fonte === "number" ? p.tamanho_fonte : null;
  if (fonte) raiz.style.setProperty("--escala-fonte", `${fonte}%`);
  if (typeof p?.alto_contraste === "boolean") raiz.classList.toggle("alto-contraste", p.alto_contraste);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);
  const qc = useQueryClient();

  const recarregar = useCallback(async () => {
    const me = await api<Usuario>("/auth/me");
    setUsuario(me);
    aplicarPreferencias(me.preferencias);
  }, []);

  useEffect(() => {
    // Ao abrir a página, tenta restaurar a sessão a partir do cookie HttpOnly (sem armazenar tokens no navegador).
    restaurarSessao()
      .then(async (ok) => {
        if (ok) await recarregar();
      })
      .catch(() => setUsuario(null))
      .finally(() => setCarregando(false));
    return aoMudarSessao((ativa) => {
      if (!ativa) setUsuario(null);
    });
  }, [recarregar]);

  useEffect(() => {
    if (!usuario) return;
    const atualizar = () => { void recarregar().catch(() => undefined); };
    window.addEventListener("focus", atualizar);
    return () => window.removeEventListener("focus", atualizar);
  }, [!!usuario, recarregar]);

  const entrar = useCallback(
    async (email: string, senha: string) => {
      const r = await api<{ access_token: string }>("/auth/login", { method: "POST", json: { email, senha } });
      qc.clear();
      definirToken(r.access_token);
      const me = await api<Usuario>("/auth/me");
      setUsuario(me);
      aplicarPreferencias(me.preferencias);
      return me;
    },
    [qc],
  );

  const sair = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } finally {
      definirToken(null);
      setUsuario(null);
      qc.clear();
    }
  }, [qc]);

  const valor = useMemo<Contexto>(
    () => ({
      usuario,
      carregando,
      entrar,
      sair,
      recarregar,
      pode: (p) => usuario?.permissoes?.includes(p) ?? false,
      tem: (p) => usuario?.perfis.includes(p) ?? false,
    }),
    [usuario, carregando, entrar, sair, recarregar],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useAuth(): Contexto {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth fora do AuthProvider");
  return c;
}

/** Destino inicial conforme o perfil principal. */
export function inicioDoPerfil(u: Usuario): string {
  if (u.perfis.includes("GESTOR")) return "/painel/dashboard";
  return "/minhas-solicitacoes";
}
