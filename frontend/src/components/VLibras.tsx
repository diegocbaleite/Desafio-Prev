import { useEffect } from "react";

/**
 * VLibras — tradutor de conteúdo digital para Libras do Governo Federal (https://vlibras.gov.br/),
 * distribuído gratuitamente para incorporação em sites. Fica no lado ESQUERDO (o TchapIA ocupa o direito).
 * O carregador só baixa o aplicativo do avatar quando o usuário clica no botão.
 * Exige liberar vlibras.gov.br na CSP do servidor que entregar o frontend (ver docs/seguranca).
 */
const ORIGEM = "https://vlibras.gov.br/app";

declare global {
  interface Window {
    VLibras?: { Widget: new (opcoes: { rootPath: string; position?: "L" | "R" }) => unknown };
  }
}

let iniciado = false;

export function VLibras() {
  useEffect(() => {
    if (iniciado || import.meta.env.MODE === "test") return;
    iniciado = true;
    const s = document.createElement("script");
    s.src = `${ORIGEM}/vlibras-plugin.js`;
    s.async = true;
    s.onload = () => window.VLibras && new window.VLibras.Widget({ rootPath: ORIGEM, position: "L" });
    s.onerror = () => {
      iniciado = false; // sem internet: o restante do portal segue funcionando
    };
    document.body.appendChild(s);
  }, []);
  return null;
}
