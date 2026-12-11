import type { QueryClient } from "@tanstack/react-query";

/** Atualiza todas as telas afetadas por uma decisão ou correção, inclusive a área do cidadão. */
export async function atualizarAtendimento(qc: QueryClient): Promise<void> {
  const chaves = ["gestao", "analise", "historico", "minhas", "solicitacao", "resposta", "notificacoes",
    "dash-ind", "dash-ser", "dash-tab", "relatorio", "relatorio-versoes", "relatorios", "auditoria"];
  await Promise.all(chaves.map((chave) => qc.invalidateQueries({ queryKey: [chave] })));
}

export const ROTULOS_DECISAO: Record<string, string> = {
  aprovar: "Aprovada pelo gestor", reprovar: "Reprovada pelo gestor", solicitar_correcao: "Correção solicitada", editar: "Texto atualizado",
};

export function autoriaMinuta(autoria: string): string {
  return autoria === "agente" ? "TchapIA" : "Gestor";
}
