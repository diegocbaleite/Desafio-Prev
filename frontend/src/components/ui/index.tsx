/* Componentes base no padrão shadcn/ui (Radix + Tailwind + class-variance-authority), com a paleta do MTPrev. */
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as TabsPrimitive from "@radix-ui/react-tabs";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// ------------------------------------------------------------------ Button
const botao = cva(
  "inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold shadow-sm transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variante: {
        primario: "bg-gradient-to-b from-mt-azul-acao to-mt-azul text-white shadow-mt-azul/30 hover:shadow-md hover:shadow-mt-azul/40 hover:brightness-110",
        destaque: "bg-gradient-to-b from-mt-verde-4 to-mt-verde-escuro text-white shadow-mt-verde-escuro/30 hover:shadow-md hover:shadow-mt-verde/40 hover:brightness-110",
        contorno: "border border-mt-azul/60 text-mt-azul bg-white hover:border-mt-azul hover:bg-mt-fundo hover:shadow-md",
        fantasma: "text-mt-azul shadow-none hover:bg-mt-fundo",
        perigo: "bg-gradient-to-b from-red-600 to-red-800 text-white shadow-red-700/30 hover:shadow-md hover:shadow-red-700/40 hover:brightness-110",
      },
      tamanho: { p: "h-8 px-3", m: "h-10 px-4", g: "h-12 px-6 text-base", icone: "h-9 w-9" },
    },
    defaultVariants: { variante: "primario", tamanho: "m" },
  },
);

export interface BotaoProps extends ComponentPropsWithoutRef<"button">, VariantProps<typeof botao> {
  asChild?: boolean;
  carregando?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, BotaoProps>(
  ({ className, variante, tamanho, asChild, carregando, children, disabled, ...p }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp ref={ref} className={cn(botao({ variante, tamanho }), className)} disabled={disabled || carregando} aria-busy={carregando || undefined} {...p}>
        {asChild ? (
          children
        ) : (
          <>
            {carregando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {children}
          </>
        )}
      </Comp>
    );
  },
);
Button.displayName = "Button";

// ------------------------------------------------------------------ Card
export function Card({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-2xl border border-mt-borda bg-white shadow-sm ring-1 ring-black/5 transition-shadow", className)} {...p} />;
}
export function CardHeader({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 p-5 pb-3", className)} {...p} />;
}
export function CardTitle({ className, ...p }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-lg font-bold text-mt-azul-acao", className)} {...p} />;
}
export function CardDescription({ className, ...p }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-mt-suave", className)} {...p} />;
}
export function CardContent({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5 pt-0", className)} {...p} />;
}

// ------------------------------------------------------------------ Formulário
const campoBase =
  "w-full rounded-lg border border-mt-borda bg-white px-3 py-2 text-sm text-mt-texto placeholder:text-mt-suave/70 transition-shadow focus:border-mt-verde focus:outline-none focus:ring-2 focus:ring-mt-verde/25 disabled:bg-mt-fundo aria-[invalid=true]:border-red-600 aria-[invalid=true]:focus:ring-red-600/25";

export const Input = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<"input">>(({ className, ...p }, ref) => (
  <input ref={ref} className={cn(campoBase, "h-10", className)} {...p} />
));
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, ComponentPropsWithoutRef<"textarea">>(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn(campoBase, "min-h-24", className)} {...p} />
));
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<"select">>(({ className, ...p }, ref) => (
  <select ref={ref} className={cn(campoBase, "h-10", className)} {...p} />
));
Select.displayName = "Select";

export function Label({ className, ...p }: ComponentPropsWithoutRef<"label">) {
  return <label className={cn("mb-1 block text-sm font-semibold text-mt-texto", className)} {...p} />;
}

export function Campo({ id, rotulo, erro, ajuda, obrigatorio, children }: { id: string; rotulo: string; erro?: string | undefined; ajuda?: string | undefined; obrigatorio?: boolean | undefined; children: ReactNode }) {
  return (
    <div>
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio && <span className="text-red-700" aria-hidden> *</span>}
      </Label>
      {children}
      {ajuda && !erro && <p id={`${id}-ajuda`} className="mt-1 text-xs text-mt-suave">{ajuda}</p>}
      {erro && (
        <p id={`${id}-erro`} role="alert" className="mt-1 text-xs font-semibold text-red-700">
          {erro}
        </p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Badge
const badge = cva("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", {
  variants: {
    tom: {
      neutro: "bg-slate-100 text-slate-800",
      azul: "bg-blue-100 text-mt-azul",
      verde: "bg-emerald-100 text-emerald-900",
      amarelo: "bg-amber-100 text-amber-900",
      vermelho: "bg-red-100 text-red-900",
      roxo: "bg-violet-100 text-violet-900",
    },
  },
  defaultVariants: { tom: "neutro" },
});
export function Badge({ className, tom, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tom }), className)} {...p} />;
}

// ------------------------------------------------------------------ Alert
const icones = { info: Info, sucesso: CheckCircle2, aviso: AlertTriangle, erro: XCircle };
const tonsAlerta = {
  info: "border-blue-200 bg-blue-50 text-mt-azul",
  sucesso: "border-emerald-200 bg-emerald-50 text-emerald-900",
  aviso: "border-amber-300 bg-amber-50 text-amber-900",
  erro: "border-red-300 bg-red-50 text-red-900",
};
export function Alerta({ tipo = "info", titulo, children, className }: { tipo?: keyof typeof icones; titulo?: string; children?: ReactNode; className?: string }) {
  const Icone = icones[tipo];
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={cn("flex gap-3 rounded-lg border p-4 text-sm", tonsAlerta[tipo], className)}>
      <Icone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div>
        {titulo && <p className="font-bold">{titulo}</p>}
        {children}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Carregando / vazio
export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 p-6 text-mt-suave">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {texto}
    </div>
  );
}

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-mt-borda bg-white p-8 text-center">
      <p className="font-semibold text-mt-azul">{titulo}</p>
      {children && <div className="mt-2 text-sm text-mt-suave">{children}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Tabela
export function Tabela({ legenda, children, className }: { legenda: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-lg border border-mt-borda bg-white", className)}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{legenda}</caption>
        {children}
      </table>
    </div>
  );
}
export function Th({ className, ...p }: ComponentPropsWithoutRef<"th">) {
  return <th scope="col" className={cn("bg-mt-fundo px-3 py-2 text-xs font-bold uppercase tracking-wide text-mt-azul", className)} {...p} />;
}
export function Td({ className, ...p }: ComponentPropsWithoutRef<"td">) {
  return <td className={cn("border-t border-mt-borda px-3 py-2 align-top", className)} {...p} />;
}

// ------------------------------------------------------------------ Dialog (Radix)
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export function DialogContent({ titulo, descricao, children, className }: { titulo: string; descricao?: string; children: ReactNode; className?: string }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-mt-noite/60" />
      <DialogPrimitive.Content
        className={cn("fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[95vw] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-white p-6 shadow-xl", className)}
      >
        <DialogPrimitive.Title className="pr-8 text-lg font-bold text-mt-azul">{titulo}</DialogPrimitive.Title>
        {descricao ? (
          <DialogPrimitive.Description className="mt-1 text-sm text-mt-suave">{descricao}</DialogPrimitive.Description>
        ) : (
          <DialogPrimitive.Description className="sr-only">{titulo}</DialogPrimitive.Description>
        )}
        <div className="mt-4">{children}</div>
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded p-1 text-mt-suave hover:bg-mt-fundo" aria-label="Fechar">
          <X className="h-5 w-5" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

// ------------------------------------------------------------------ Tabs (Radix)
export const Tabs = TabsPrimitive.Root;
export function TabsList({ className, ...p }: ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cn("flex flex-wrap gap-1 border-b border-mt-borda", className)} {...p} />;
}
export function TabsTrigger({ className, ...p }: ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "-mb-px border-b-2 border-transparent px-4 py-2 text-sm font-semibold text-mt-suave hover:text-mt-azul data-[state=active]:border-mt-verde data-[state=active]:text-mt-azul cursor-pointer",
        className,
      )}
      {...p}
    />
  );
}
export const TabsContent = forwardRef<HTMLDivElement, ComponentPropsWithoutRef<typeof TabsPrimitive.Content>>(({ className, ...p }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn("pt-4", className)} {...p} />
));
TabsContent.displayName = "TabsContent";

// ------------------------------------------------------------------ Paginação
export function Paginacao({ pagina, total, tamanho, onMudar }: { pagina: number; total: number; tamanho: number; onMudar: (p: number) => void }) {
  const paginas = Math.max(1, Math.ceil(total / tamanho));
  return (
    <nav aria-label="Paginação" className="mt-3 flex items-center justify-between text-sm text-mt-suave">
      <span>
        {total} registro(s) — página {pagina} de {paginas}
      </span>
      <div className="flex gap-2">
        <Button variante="contorno" tamanho="p" disabled={pagina <= 1} onClick={() => onMudar(pagina - 1)}>
          Anterior
        </Button>
        <Button variante="contorno" tamanho="p" disabled={pagina >= paginas} onClick={() => onMudar(pagina + 1)}>
          Próxima
        </Button>
      </div>
    </nav>
  );
}
