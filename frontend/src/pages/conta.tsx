import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { inicioDoPerfil, useAuth } from "@/auth/AuthContext";
import { Pagina } from "@/components/layout";
import { Alerta, Button, Campo, Card, CardContent, Input } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";

const senhaForte = z
  .string()
  .min(10, "Mínimo de 10 caracteres.")
  .regex(/[A-Za-z]/, "Inclua ao menos uma letra.")
  .regex(/\d/, "Inclua ao menos um número.");

const esquemaLogin = z.object({ email: z.email("E-mail inválido."), senha: z.string().min(1, "Informe a senha.") });

export function Entrar() {
  const { entrar } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [erro, setErro] = useState<string | null>(null);
  const f = useForm<z.infer<typeof esquemaLogin>>({ resolver: zodResolver(esquemaLogin) });
  const proximo = params.get("proximo");

  async function enviar(d: z.infer<typeof esquemaLogin>) {
    setErro(null);
    try {
      const u = await entrar(d.email, d.senha);
      nav(proximo && proximo.startsWith("/") && !proximo.startsWith("//") ? proximo : inicioDoPerfil(u), { replace: true });
    } catch (e) {
      setErro(mensagemErro(e));
    }
  }
  return (
    <Pagina titulo="Entrar" descricao="Acesse com sua conta acadêmica." largura="max-w-md">
      <Card>
        <CardContent className="pt-5">
          <form className="grid gap-4" onSubmit={f.handleSubmit(enviar)} noValidate>
            <Campo id="email" rotulo="E-mail" erro={f.formState.errors.email?.message} obrigatorio>
              <Input id="email" type="email" autoComplete="username" {...f.register("email")} aria-invalid={!!f.formState.errors.email} />
            </Campo>
            <Campo id="senha" rotulo="Senha" erro={f.formState.errors.senha?.message} obrigatorio>
              <Input id="senha" type="password" autoComplete="current-password" {...f.register("senha")} aria-invalid={!!f.formState.errors.senha} />
            </Campo>
            {erro && <Alerta tipo="erro">{erro}</Alerta>}
            <Button type="submit" carregando={f.formState.isSubmitting}>Entrar</Button>
            <div className="flex justify-between text-sm">
              <Link to="/recuperar-senha" className="text-mt-azul underline">Esqueci minha senha</Link>
              <Link to="/cadastro" className="text-mt-azul underline">Criar conta</Link>
            </div>
          </form>
        </CardContent>
      </Card>
      <Alerta tipo="info" className="mt-4" titulo="Contas de demonstração (fictícias)">
        <p><strong>Cidadão:</strong> diego@demo.mtprev.example</p>
        <p><strong>Gestor (painel):</strong> gestor@demo.mtprev.example</p>
        <p className="mt-2">Senha definida na configuração da demonstração. Você também pode criar outras contas de cidadão.</p>
      </Alerta>
    </Pagina>
  );
}

const esquemaCadastro = z
  .object({
    nome: z.string().min(3, "Informe o nome completo.").max(160),
    email: z.email("E-mail inválido."),
    senha: senhaForte,
    confirmacao: z.string(),
    aceite_privacidade: z.boolean().refine((v) => v, "É necessário aceitar a política de privacidade."),
  })
  .refine((d) => d.senha === d.confirmacao, { path: ["confirmacao"], message: "As senhas não coincidem." });

export function Cadastro() {
  const { entrar } = useAuth();
  const nav = useNavigate();
  const f = useForm<z.infer<typeof esquemaCadastro>>({ resolver: zodResolver(esquemaCadastro), defaultValues: { aceite_privacidade: false } });
  const m = useMutation({
    mutationFn: async (d: z.infer<typeof esquemaCadastro>) => {
      await api("/auth/cadastro", { method: "POST", json: { nome: d.nome, email: d.email, senha: d.senha, aceite_privacidade: d.aceite_privacidade } });
      await entrar(d.email, d.senha);
    },
    onSuccess: () => nav("/minhas-solicitacoes"),
  });
  const e = f.formState.errors;
  return (
    <Pagina titulo="Cadastro acadêmico" descricao="Crie uma conta de cidadão para registrar solicitações. Use somente dados fictícios." largura="max-w-md">
      <Card>
        <CardContent className="pt-5">
          <form className="grid gap-4" onSubmit={f.handleSubmit((d) => m.mutate(d))} noValidate>
            <Campo id="nome" rotulo="Nome completo" erro={e.nome?.message} obrigatorio>
              <Input id="nome" autoComplete="name" {...f.register("nome")} aria-invalid={!!e.nome} />
            </Campo>
            <Campo id="email-cad" rotulo="E-mail" erro={e.email?.message} obrigatorio>
              <Input id="email-cad" type="email" autoComplete="email" {...f.register("email")} aria-invalid={!!e.email} />
            </Campo>
            <Campo id="senha-cad" rotulo="Senha" erro={e.senha?.message} ajuda="Mínimo de 10 caracteres, com letras e números." obrigatorio>
              <Input id="senha-cad" type="password" autoComplete="new-password" {...f.register("senha")} aria-invalid={!!e.senha} />
            </Campo>
            <Campo id="conf" rotulo="Confirme a senha" erro={e.confirmacao?.message} obrigatorio>
              <Input id="conf" type="password" autoComplete="new-password" {...f.register("confirmacao")} aria-invalid={!!e.confirmacao} />
            </Campo>
            <div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" {...f.register("aceite_privacidade")} />
                <span>Li e aceito a <Link to="/privacidade" className="text-mt-azul underline">política de privacidade</Link> e declaro que usarei apenas dados fictícios.</span>
              </label>
              {e.aceite_privacidade && <p role="alert" className="mt-1 text-xs font-semibold text-red-700">{e.aceite_privacidade.message}</p>}
            </div>
            {m.isError && <Alerta tipo="erro">{mensagemErro(m.error)}</Alerta>}
            <Button type="submit" variante="destaque" carregando={m.isPending}>Criar conta</Button>
          </form>
        </CardContent>
      </Card>
    </Pagina>
  );
}

const esquemaRedefinir = z
  .object({ token: z.string().min(10, "Informe o código recebido."), nova_senha: senhaForte, confirmacao: z.string() })
  .refine((d) => d.nova_senha === d.confirmacao, { path: ["confirmacao"], message: "As senhas não coincidem." });

export function RecuperarSenha() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const pedir = useMutation({
    mutationFn: () => api<{ mensagem: string; token_demonstracao?: string }>("/auth/recuperar-senha", { method: "POST", json: { email } }),
    onSuccess: (r) => {
      setEnviado(true);
      setToken(r.token_demonstracao ?? null);
    },
  });
  const f = useForm<z.infer<typeof esquemaRedefinir>>({ resolver: zodResolver(esquemaRedefinir) });
  const redefinir = useMutation({
    mutationFn: (d: z.infer<typeof esquemaRedefinir>) => api("/auth/redefinir-senha", { method: "POST", json: { token: d.token, nova_senha: d.nova_senha } }),
  });
  const e = f.formState.errors;
  return (
    <Pagina titulo="Recuperação de senha" largura="max-w-md">
      <Card>
        <CardContent className="grid gap-4 pt-5">
          <form className="grid gap-3" onSubmit={(ev) => { ev.preventDefault(); pedir.mutate(); }}>
            <Campo id="email-rec" rotulo="E-mail cadastrado" obrigatorio>
              <Input id="email-rec" type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} required />
            </Campo>
            <Button type="submit" carregando={pedir.isPending}>Solicitar código</Button>
          </form>
          {enviado && <Alerta tipo="info">Se o e-mail estiver cadastrado, um código de redefinição foi gerado (válido por tempo limitado).</Alerta>}
          {token && (
            <Alerta tipo="aviso" titulo="Ambiente de demonstração">
              Não há envio real de e-mail neste protótipo. Código gerado: <code className="break-all font-mono">{token}</code>
            </Alerta>
          )}
          {enviado && (
            <form className="grid gap-3 border-t border-mt-borda pt-4" onSubmit={f.handleSubmit((d) => redefinir.mutate(d))} noValidate>
              <Campo id="token" rotulo="Código" erro={e.token?.message} obrigatorio>
                <Input id="token" defaultValue={token ?? ""} {...f.register("token")} />
              </Campo>
              <Campo id="nova" rotulo="Nova senha" erro={e.nova_senha?.message} obrigatorio>
                <Input id="nova" type="password" autoComplete="new-password" {...f.register("nova_senha")} />
              </Campo>
              <Campo id="conf-nova" rotulo="Confirme a nova senha" erro={e.confirmacao?.message} obrigatorio>
                <Input id="conf-nova" type="password" autoComplete="new-password" {...f.register("confirmacao")} />
              </Campo>
              {redefinir.isError && <Alerta tipo="erro">{mensagemErro(redefinir.error)}</Alerta>}
              {redefinir.isSuccess && <Alerta tipo="sucesso">Senha redefinida. <Link to="/entrar" className="underline">Entrar</Link></Alerta>}
              <Button type="submit" variante="destaque" carregando={redefinir.isPending}>Redefinir senha</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </Pagina>
  );
}
