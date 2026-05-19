import { parseBRValue, parseMoneyStringPtBR } from "./format";
import { businessCategories, categoriesFor, personalCategories } from "./seed";

export type StatementRowKind = "income" | "expense";

export interface ParsedStatementRow {
  date: string;
  description: string;
  amount: number;
  kind: StatementRowKind;
  /** Texto original do valor no arquivo (extrato), para conferência na prévia. */
  originalAmountRaw?: string;
}

export interface ParsedStatement {
  rows: ParsedStatementRow[];
  bankLabel: string | null;
  periodStart: string | null;
  periodEnd: string | null;
}

const ALL_CATS = [...new Set([...personalCategories, ...businessCategories])];

const BANK_BY_FILENAME: [RegExp, string][] = [
  [/nubank|nu[_-]?bank/i, "Nubank"],
  [/itau|itaú|itaucard/i, "Itaú"],
  [/bradesco/i, "Bradesco"],
  [/bb\b|bancodobrasil|banco[_-]?do[_-]?brasil/i, "Banco do Brasil"],
  [/santander/i, "Santander"],
  [/caixa|cef\b/i, "Caixa"],
  [/inter\b|bancointer/i, "Inter"],
  [/c6[_-]?bank|c6bank/i, "C6 Bank"],
  [/xp\b|xpinvest/i, "XP"],
  [/picpay/i, "PicPay"],
  [/mercadopago/i, "Mercado Pago"],
  [/original/i, "Banco Original"],
];

export function guessBankFromFilename(name: string): string | null {
  for (const [re, label] of BANK_BY_FILENAME) {
    if (re.test(name)) return label;
  }
  return null;
}

function extractOfxTag(block: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>([^<\\r\\n]*)`, "i");
  const m = block.match(re);
  return m?.[1]?.trim() ?? null;
}

function parseOfxDate(raw: string | null): string | null {
  if (!raw) return null;
  const d = raw.replace(/^(\d{4})(\d{2})(\d{2})/, "$1-$2-$3");
  const iso = d.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(iso + "T12:00:00").toISOString();
  return null;
}

const LARGE_AMOUNT_THRESHOLD = 1_000_000;

function warnSuspiciousParsedAmount(parsed: number, originalRaw: string, source: string) {
  if (parsed > LARGE_AMOUNT_THRESHOLD) {
    console.warn(
      `[extrato] Valor parseado acima de R$ 1.000.000 (${parsed}). Original: "${originalRaw}" (${source})`,
    );
  }
}

function parseOfxFile(content: string, filename: string): ParsedStatement {
  const upper = content.toUpperCase();
  if (!upper.includes("<OFX>") && !upper.includes("OFXHEADER")) {
    throw new Error(
      "Arquivo OFX/OFC inválido ou corrompido. Exporte novamente pelo app do banco (formato OFX 102).",
    );
  }

  const org = content.match(/<ORG>([^<\r\n]+)/i)?.[1]?.trim() ?? null;
  const fid = content.match(/<FID>([^<\r\n]+)/i)?.[1]?.trim() ?? null;
  const bankFromContent = org || fid || null;
  const bankLabel = bankFromContent ?? guessBankFromFilename(filename);

  const rows: ParsedStatementRow[] = [];
  const re = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    const block = m[1];
    const dt = parseOfxDate(extractOfxTag(block, "DTPOSTED") || extractOfxTag(block, "DTUSER"));
    const memo = extractOfxTag(block, "MEMO") || "";
    const name = extractOfxTag(block, "NAME") || "";
    const desc = [name, memo].filter(Boolean).join(" — ") || "Movimentação";
    const trn = extractOfxTag(block, "TRNAMT");
    if (!dt || trn == null) continue;
    const rawStr = String(trn).trim();
    const rawAmt = rawStr.includes(",")
      ? parseBRValue(rawStr)
      : parseFloat(rawStr.replace(",", "."));
    if (Number.isNaN(rawAmt)) continue;
    const kind: StatementRowKind = rawAmt >= 0 ? "income" : "expense";
    const amount = Math.abs(rawAmt);
    warnSuspiciousParsedAmount(amount, rawStr, "OFX TRNAMT");
    rows.push({
      date: dt,
      description: desc.trim(),
      amount,
      kind,
      originalAmountRaw: rawStr,
    });
  }

  if (!rows.length) {
    throw new Error(
      "Nenhuma transação encontrada no OFX. Verifique se o arquivo contém lançamentos e não é apenas saldo.",
    );
  }

  const dates = rows.map((r) => new Date(r.date).getTime()).sort((a, b) => a - b);
  return {
    rows,
    bankLabel,
    periodStart: new Date(dates[0]).toISOString(),
    periodEnd: new Date(dates[dates.length - 1]).toISOString(),
  };
}

/** Interpreta célula de valor do CSV (formato monetário BR / exportações). */
function parseBrazilianNumber(cell: string): number {
  const n = parseMoneyStringPtBR(cell);
  return Number.isFinite(n) ? n : 0;
}

function detectDelimiter(line: string): ";" | "," | "\t" {
  const counts = {
    ";": (line.match(/;/g) || []).length,
    ",": (line.match(/,/g) || []).length,
    "\t": (line.match(/\t/g) || []).length,
  };
  if (counts["\t"] >= 2) return "\t";
  if (counts[";"] >= counts[","]) return ";";
  return ",";
}

function splitCsvLine(line: string, delim: ";" | "," | "\t"): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && c === delim) {
      out.push(cur);
      cur = "";
      continue;
    }
    cur += c;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function scoreHeaderForDate(h: string): number {
  const n = normalizeHeader(h);
  if (/\bdata\b/.test(n)) return 10;
  if (/\bdate\b/.test(n)) return 8;
  if (n.includes("dt") || n.includes("dia")) return 5;
  return 0;
}

function scoreHeaderForDesc(h: string): number {
  const n = normalizeHeader(h);
  if (n.includes("descricao") || n.includes("historico") || n.includes("lançamento")) return 10;
  if (n.includes("memo") || n.includes("titulo") || n.includes("estabelecimento")) return 8;
  if (n.includes("detail") || n.includes("description")) return 6;
  return 0;
}

function scoreHeaderForAmount(h: string): number {
  const n = normalizeHeader(h);
  if (n.includes("valor")) return 10;
  if (n.includes("amount") || n.includes("trnamt")) return 8;
  if (n.includes("credit") || n.includes("debit")) return 4;
  return 0;
}

function scoreHeaderForType(h: string): number {
  const n = normalizeHeader(h);
  if (n.includes("tipo") || n.includes("entrada") || n.includes("saida")) return 8;
  if (n.includes("credit") && n.includes("debit")) return 0;
  if (n.includes("dc") || n.includes("d c")) return 6;
  return 0;
}

function parseCsvFile(content: string, filename: string): ParsedStatement {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error(
      "O CSV está vazio ou só contém cabeçalho. Exporte o extrato completo pelo app do banco.",
    );
  }

  const delim = detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delim);
  if (headers.length < 2) {
    throw new Error("Não foi possível detectar colunas no CSV (separador inválido).");
  }

  const pickBest = (score: (h: string) => number) =>
    headers.reduce((best, h, i) => (score(h) > score(headers[best]) ? i : best), 0);

  let idxDate = pickBest(scoreHeaderForDate);
  let idxDesc = pickBest(scoreHeaderForDesc);
  let idxAmt = pickBest(scoreHeaderForAmount);
  const idxType = headers.findIndex((h) => scoreHeaderForType(h) > 0);

  if (scoreHeaderForDate(headers[idxDate]) === 0) {
    idxDate = 0;
    idxDesc = Math.min(1, headers.length - 1);
    idxAmt = Math.min(2, headers.length - 1);
  }
  if (idxDesc === idxDate) idxDesc = (idxDate + 1) % headers.length;
  if (idxAmt === idxDate || idxAmt === idxDesc) {
    for (let i = 0; i < headers.length; i++) {
      if (i !== idxDate && i !== idxDesc) {
        idxAmt = i;
        break;
      }
    }
  }

  const rows: ParsedStatementRow[] = [];
  for (let li = 1; li < lines.length; li++) {
    const cells = splitCsvLine(lines[li], delim);
    if (cells.length < 2) continue;
    const dateCell = cells[idxDate] ?? "";
    const descCell = cells[idxDesc] ?? "";
    const amtCell = cells[idxAmt] ?? "0";
    const iso = parseLooseDate(dateCell);
    if (!iso) continue;
    let amount = parseBrazilianNumber(amtCell);
    if (amount === 0 && amtCell.trim() === "") continue;

    let kind: StatementRowKind = "expense";
    if (idxType >= 0 && cells[idxType]) {
      const t = normalizeHeader(cells[idxType]);
      if (t.includes("cred") || t.includes("entrada") || t === "c") kind = "income";
      else if (t.includes("deb") || t.includes("saida") || t === "d") kind = "expense";
    } else {
      kind = amount < 0 ? "expense" : "income";
      amount = Math.abs(amount);
    }

    if (amount <= 0) continue;
    const originalRaw = amtCell.trim();
    warnSuspiciousParsedAmount(amount, originalRaw, "CSV");
    rows.push({
      date: iso,
      description: descCell || "Movimentação",
      amount,
      kind,
      originalAmountRaw: originalRaw,
    });
  }

  if (!rows.length) {
    throw new Error(
      "Nenhuma linha válida no CSV. Confirme colunas de data (DD/MM/AAAA), descrição e valor, ou exporte OFX.",
    );
  }

  const dates = rows.map((r) => new Date(r.date).getTime()).sort((a, b) => a - b);
  return {
    rows,
    bankLabel: guessBankFromFilename(filename),
    periodStart: new Date(dates[0]).toISOString(),
    periodEnd: new Date(dates[dates.length - 1]).toISOString(),
  };
}

function parseLooseDate(s: string): string | null {
  const t = s.trim();
  const br = t.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (br) {
    const d = parseInt(br[1], 10);
    const mo = parseInt(br[2], 10);
    let y = parseInt(br[3], 10);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    const dt = new Date(y, mo - 1, d, 12, 0, 0);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const dt = new Date(parseInt(iso[1], 10), parseInt(iso[2], 10) - 1, parseInt(iso[3], 10), 12);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }
  return null;
}

export function suggestCategoryFromDescription(
  description: string,
  area: "personal" | "business",
  type?: "income" | "expense",
): string {
  const d = description.toLowerCase();
  const pool = type
    ? categoriesFor(area, type)
    : area === "personal"
      ? personalCategories
      : businessCategories;

  const rules: [RegExp, string][] = [
    [/uber|99pop|taxi|cabify|indriver/i, "Transporte"],
    [/ifood|rappi|restaur|lanch|padaria|mercado\s*pago.*restaur/i, "Alimentação"],
    [
      /netflix|spotify|prime video|disney|hbo|apple\.com\/bill|google\s*storage|icloud|github|notion|figma|adobe|microsoft 365|openai|chatgpt/i,
      "Assinaturas",
    ],
    [/farmac|drogar|drogasil|pague menos/i, "Saúde"],
    [/academ|smart fit|bluefit|crossfit/i, "Saúde"],
    [/posto|shell|ipiranga|petrobras|combust/i, "Transporte"],
    [/supermerc|carrefour|pao de acucar|extra|atacado|assai|mercado/i, "Mercado"],
    [/amazon|magalu|mercadolivre|shopee|aliexpress/i, "Outros"],
    [/energ|enel|light|cemig|copel|água|sabesp|sanepar/i, "Outros"],
    [/salario|folha|provento|deposito.*salario/i, "Outros"],
    [/pix recebido|ted.*receb|transferencia.*receb/i, "Outros"],
    [
      /anuidade|tarifa|iof|pacote serviços/i,
      area === "personal" ? "Cartão Pessoal" : "Tarifas Bancárias",
    ],
  ];

  for (const [re, cat] of rules) {
    if (re.test(d) && pool.includes(cat)) return cat;
  }

  const fallback = pool.includes("Outros") ? "Outros" : (pool[0] ?? "Outros");
  for (const c of ALL_CATS) {
    if (d.includes(c.toLowerCase().slice(0, 6)) && pool.includes(c)) return c;
  }
  return fallback;
}

export function parseBankStatementFile(text: string, filename: string): ParsedStatement {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "ofx" || ext === "ofc") {
    return parseOfxFile(text, filename);
  }
  if (ext === "csv" || ext === "txt") {
    return parseCsvFile(text, filename);
  }
  throw new Error("Formato não suportado. Use apenas CSV ou OFX/OFC.");
}
