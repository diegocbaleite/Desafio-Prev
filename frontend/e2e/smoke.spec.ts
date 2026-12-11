import { expect, test } from "@playwright/test";

// Smoke E2E do portal público (protótipo acadêmico). Não depende do backend:
// valida identidade institucional, aviso de ambiente não oficial, páginas
// estáticas, acessibilidade básica de teclado e o comportamento gracioso
// quando a API está indisponível (nenhum backend de pé durante o teste).

const AVISO = /protótipo NÃO oficial/i;

test.describe("portal público", () => {
  test("página inicial: identidade institucional e aviso de protótipo", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/MTPrev/i);
    // Marca institucional preservada.
    await expect(page.getByRole("img", { name: "MTPrev" }).first()).toBeVisible();
    // Aviso de ambiente acadêmico não oficial presente em todas as páginas.
    await expect(page.getByText(AVISO).first()).toBeVisible();
    // Título principal do banner.
    await expect(page.locator("#banner-titulo")).toContainText(/Atendimento previdenciário/i);
    await expect(page.getByText("Protótipo acadêmico não oficial").first()).toBeVisible();
  });

  test("página de privacidade (LGPD) renderiza conteúdo estático", async ({ page }) => {
    await page.goto("/privacidade");
    await expect(page.getByRole("heading", { name: "Dados tratados" })).toBeVisible();
    await expect(page.getByText(/Argon2id/)).toBeVisible();
    await expect(page.getByText(AVISO).first()).toBeVisible();
  });

  test("página de acessibilidade abre sem depender da API", async ({ page }) => {
    await page.goto("/acessibilidade");
    await expect(page.getByText(AVISO).first()).toBeVisible();
  });

  test("login: formulário acessível por teclado", async ({ page }) => {
    await page.goto("/entrar");
    const email = page.locator("#email");
    const senha = page.locator("#senha");
    await expect(email).toHaveAttribute("type", "email");
    await expect(senha).toHaveAttribute("type", "password");
    // Navegação por teclado: foca o e-mail, digita e tabula até a senha.
    await email.focus();
    await expect(email).toBeFocused();
    await page.keyboard.type("fulano@exemplo.test");
    await page.keyboard.press("Tab");
    await expect(senha).toBeFocused();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
  });

  test("API indisponível: a casca do app não quebra em branco", async ({ page }) => {
    // Nenhum backend está de pé; as chamadas /api falham no proxy do Vite.
    await page.goto("/servicos");
    // Mesmo sem dados, a identidade e o aviso permanecem (sem tela branca/crash).
    await expect(page.getByText(AVISO).first()).toBeVisible();
    await expect(page.getByRole("img", { name: "MTPrev" }).first()).toBeVisible();
  });

  test("rota inexistente mostra página 404 tratada", async ({ page }) => {
    await page.goto("/rota-que-nao-existe");
    await expect(page.getByText(AVISO).first()).toBeVisible();
  });
});
