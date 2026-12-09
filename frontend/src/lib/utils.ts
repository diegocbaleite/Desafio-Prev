import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...entradas: ClassValue[]): string {
  return twMerge(clsx(entradas));
}

const fmtData = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Cuiaba" });
const fmtDataHora = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Cuiaba" });

export function data(iso: string | null | undefined): string {
  return iso ? fmtData.format(new Date(iso)) : "—";
}

export function dataHora(iso: string | null | undefined): string {
  return iso ? fmtDataHora.format(new Date(iso)) : "—";
}

export function numero(v: number | null | undefined, casas = 0): string {
  return v === null || v === undefined ? "—" : v.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: 0 });
}

export function percentual(v: number | null | undefined): string {
  return v === null || v === undefined ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function rotuloOpcao(v: string): string {
  const s = v.replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const PROTOCOLO_RE = /^MTP-\d{4}-\d{6}$/;
