import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { Alerta, Button, Campo, Card, CardContent, CardDescription, CardHeader, CardTitle, Dialog, DialogContent, DialogTrigger, Input, Textarea } from "@/components/ui";
import { api, mensagemErro } from "@/lib/api";
import { atualizarAtendimento } from "@/lib/atendimento";
import type { MinutaInfo } from "@/lib/tipos";

export function EditarMinuta({ solicitacaoId, minuta, retificacao = false }: { solicitacaoId: string; minuta: MinutaInfo; retificacao?: boolean }) {
  const qc = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState(minuta.minuta_texto);
  const [just, setJust] = useState("");
  const m = useMutation({
    mutationFn: () => api(`/revisoes/individuais/${solicitacaoId}/minuta`, { method: "POST", json: { minuta_texto: texto, versao_base: minuta.versao, justificativa: just } }),
    onSuccess: async () => { setAberto(false); await atualizarAtendimento(qc); },
    onError: () => { void atualizarAtendimento(qc); },
  });
  function abrir(valor: boolean) {
    if (m.isPending) return;
    if (valor) { setTexto(minuta.minuta_texto); setJust(""); m.reset(); }
    setAberto(valor);
  }
  return (
    <Dialog open={aberto} onOpenChange={abrir}>
      <DialogTrigger asChild><Button variante="contorno"><Pencil className="h-4 w-4" aria-hidden />{retificacao ? "Retificar resposta" : "Editar resposta"}</Button></DialogTrigger>
      <DialogContent titulo={retificacao ? "Retificar resposta enviada" : "Editar resposta ao cidadão"} descricao="Ao salvar, uma nova versão será criada e precisará da aprovação do gestor." className="max-w-3xl">
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!m.isPending) m.mutate(); }}>
          {retificacao && <Alerta tipo="aviso">A resposta anterior deixará de ficar disponível ao cidadão até a aprovação da nova versão.</Alerta>}
          <Campo id="txt-minuta" rotulo="Resposta" obrigatorio><Textarea id="txt-minuta" disabled={m.isPending} value={texto} onChange={(e) => setTexto(e.target.value)} className="min-h-80" /></Campo>
          <Campo id="just-minuta" rotulo="Motivo da alteração" obrigatorio ajuda="Informe pelo menos 5 caracteres."><Input id="just-minuta" disabled={m.isPending} value={just} onChange={(e) => setJust(e.target.value)} /></Campo>
          {m.isError && <Alerta tipo="erro">{mensagemErro(m.error)}</Alerta>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" carregando={m.isPending} disabled={just.trim().length < 5 || texto.trim().length < 20}>Salvar nova versão</Button>
            <Button type="button" variante="contorno" disabled={m.isPending} onClick={() => abrir(false)}>Cancelar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DecisaoSolicitacao({ solicitacaoId, minuta }: { solicitacaoId: string; minuta: MinutaInfo }) {
  const qc = useQueryClient();
  const [just, setJust] = useState("");
  const m = useMutation({
    mutationFn: (acao: "aprovar" | "reprovar" | "solicitar-correcao") => api(`/revisoes/individuais/${solicitacaoId}/${acao}`, {
      method: "POST", json: { justificativa: just.trim(), versao: minuta.versao, hash_conteudo: minuta.hash_conteudo },
    }),
    onSuccess: async () => { setJust(""); await atualizarAtendimento(qc); },
    onError: () => { void atualizarAtendimento(qc); },
  });
  const bloqueado = m.isPending || just.trim().length < 5;
  return (
    <Card className="border-mt-verde ring-1 ring-mt-verde/20">
      <CardHeader><CardTitle>Aprovação do gestor</CardTitle><CardDescription>Confira a resposta da versão {minuta.versao} e registre o motivo da sua decisão.</CardDescription></CardHeader>
      <CardContent className="grid gap-3">
        <Campo id="just-decisao" rotulo="Justificativa da decisão" obrigatorio ajuda="Informe pelo menos 5 caracteres. O motivo fica registrado no histórico.">
          <Textarea id="just-decisao" disabled={m.isPending} placeholder="Ex.: Documentos e fontes conferidos. Resposta adequada ao pedido." value={just} onChange={(e) => setJust(e.target.value)} />
        </Campo>
        {m.isError && <Alerta tipo="erro">{mensagemErro(m.error)}</Alerta>}
        <Button variante="destaque" className="h-auto min-h-12 whitespace-normal py-3" disabled={bloqueado} carregando={m.isPending && m.variables === "aprovar"} onClick={() => m.mutate("aprovar")}>Aprovar e enviar ao cidadão</Button>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
          <Button variante="contorno" disabled={bloqueado} onClick={() => m.mutate("solicitar-correcao")}>Solicitar correção</Button>
          <Button variante="perigo" disabled={bloqueado} onClick={() => m.mutate("reprovar")}>Reprovar resposta</Button>
        </div>
        <p className="text-xs text-mt-suave">Aprovar libera esta resposta no portal do cidadão. Correção e reprovação mantêm o envio bloqueado.</p>
      </CardContent>
    </Card>
  );
}
