/** Diff por linhas (LCS) para comparar versões de minutas e relatórios. */
export type LinhaDiff = { tipo: "igual" | "adicionada" | "removida"; texto: string };

export function diffLinhas(antes: string, depois: string): LinhaDiff[] {
  const a = antes.split("\n");
  const b = depois.split("\n");
  const n = a.length;
  const m = b.length;
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: LinhaDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ tipo: "igual", texto: a[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      out.push({ tipo: "removida", texto: a[i++]! });
    } else {
      out.push({ tipo: "adicionada", texto: b[j++]! });
    }
  }
  while (i < n) out.push({ tipo: "removida", texto: a[i++]! });
  while (j < m) out.push({ tipo: "adicionada", texto: b[j++]! });
  return out;
}
