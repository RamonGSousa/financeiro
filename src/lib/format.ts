export const fmtCurrency = (n: number, currency = "BRL") =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency, maximumFractionDigits: 2 }).format(
    n || 0,
  );

export const fmtCompact = (n: number) =>
  new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(n || 0);

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });

export const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Milhar com ponto, decimal com vírgula (ex.: "1.250,75"). Remove símbolo R$ e espaços comuns. */
export function parseBRValue(str: string): number {
  const s = str
    .trim()
    .replace(/\u00a0/g, " ")
    .replace(/R\$\s?/gi, "")
    .replace(/\s/g, "")
    .replace(/\./g, "")
    .replace(",", ".");
  const n = parseFloat(s);
  return n;
}

/**
 * Valor monetário em texto (extrato CSV ou campo do app): R$, parênteses como negativo,
 * formato BR (1.234,56), só milhares com pontos (1.234.567), ou decimal com ponto (ex.: 1234.56).
 */
export function parseMoneyStringPtBR(cell: string): number {
  let s = cell
    .trim()
    .replace(/\u00a0/g, " ")
    .replace(/R\$\s?/gi, "");
  if (/^\(.*\)$/.test(s)) {
    const inner = s.slice(1, -1).trim();
    s = `-${inner}`;
  }
  s = s.replace(/\s/g, "");
  if (!s || s === "-") return NaN;

  if (s.includes(",")) {
    const n = parseBRValue(s);
    return Number.isFinite(n) ? n : NaN;
  }

  if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) {
    const n = parseFloat(s.replace(/\./g, ""));
    return Number.isFinite(n) ? n : NaN;
  }

  if (/^-?\d+\.\d{1,2}$/.test(s)) {
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : NaN;
  }

  const n = parseFloat(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
}
