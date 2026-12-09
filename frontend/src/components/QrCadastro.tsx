import { QrCode, X } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { useAuth } from "@/auth/AuthContext";

/**
 * QR Code para abrir o cadastro no celular. Fica no lado ESQUERDO (junto do VLibras; o TchapIA ocupa o direito).
 * O endereço vem de VITE_URL_PUBLICA (endereço público do portal) ou, na falta dele, da origem atual.
 * Gerado localmente no navegador — nenhum serviço externo recebe a URL.
 */
const BASE = (import.meta.env.VITE_URL_PUBLICA as string | undefined)?.replace(/\/$/, "") || window.location.origin;
const URL_CADASTRO = `${BASE}/cadastro`;
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(BASE);

export function QrCadastro() {
  const { usuario } = useAuth();
  const { pathname } = useLocation();
  const [aberto, setAberto] = useState(false);
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (!aberto || svg) return;
    QRCode.toString(URL_CADASTRO, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000444", light: "#ffffff" } })
      .then((s) => setSvg(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`))
      .catch(() => setSvg(null));
  }, [aberto, svg]);

  if (usuario || pathname === "/cadastro") return null;

  return (
    <div className={aberto ? "fixed bottom-4 left-16 z-40 print:hidden" : "fixed bottom-4 left-3 z-40 print:hidden"}>
      {aberto ? (
        <div role="dialog" aria-label="Cadastro pelo celular" className="w-60 rounded-xl border border-mt-borda bg-white p-4 text-center shadow-xl">
          <div className="mb-2 flex items-start justify-between gap-2 text-left">
            <p className="text-sm font-bold text-mt-azul-acao">Cadastre-se pelo celular</p>
            <button onClick={() => setAberto(false)} className="rounded p-0.5 text-mt-suave hover:bg-mt-fundo" aria-label="Fechar QR Code">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <div className="mx-auto grid h-44 w-44 place-items-center border-4 border-mt-verde bg-white p-1">
            {svg ? <img src={svg} alt={`QR Code que abre ${URL_CADASTRO}`} className="h-full w-full" /> : <span className="text-xs text-mt-suave">Gerando…</span>}
          </div>
          <p className="mt-2 text-xs text-mt-texto">Aponte a câmera do celular para abrir o cadastro.</p>
          <a href={URL_CADASTRO} className="mt-1 block break-all text-[11px] text-mt-azul-acao underline">{URL_CADASTRO}</a>
          {LOCAL && (
            <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-950">
              Endereço local: o celular só abre se estiver na mesma máquina. Em produção, defina VITE_URL_PUBLICA.
            </p>
          )}
        </div>
      ) : (
        <button
          onClick={() => setAberto(true)}
          className="flex items-center gap-2 rounded-full bg-mt-azul-acao px-4 py-3 text-sm font-bold text-white shadow-lg hover:bg-mt-azul"
          aria-expanded={false}
          aria-label="Mostrar QR Code para cadastro pelo celular"
        >
          <QrCode className="h-5 w-5" aria-hidden /> Cadastro pelo celular
        </button>
      )}
    </div>
  );
}
