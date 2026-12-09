import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "@/auth/AuthContext";
import { Rotas } from "./App";

function montar(rota: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[rota]}>
        <AuthProvider><Rotas /></AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("rotas", () => {
  it("rota protegida sem sessão redireciona para o login", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ detail: "sem sessão" }), { status: 401, headers: { "Content-Type": "application/json" } })));
    montar("/painel/dashboard");
    expect(await screen.findByRole("button", { name: /entrar/i })).toBeInTheDocument();
  });
  it("identifica o ambiente acadêmico", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).includes("/auth/") ? new Response("{}", { status: 401 }) : new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } }))));
    montar("/acessibilidade");
    expect((await screen.findAllByText(/acadêmic/i)).length).toBeGreaterThan(0);
  });
});
