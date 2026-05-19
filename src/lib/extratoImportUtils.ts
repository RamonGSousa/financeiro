import type { PurchaseInstallmentRecord, Transaction } from "./types";

export function importRowFingerprint(dateIso: string, amount: number, description: string): string {
  const d = new Date(dateIso);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const amt = Math.round(amount * 100) / 100;
  const desc = description.trim().toLowerCase().slice(0, 160);
  return `extrato|${day}|${amt}|${desc}`;
}

export function sameCalendarDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function amountsClose(a: number, b: number, eps = 0.02): boolean {
  return Math.abs(a - b) <= eps;
}

export function rowMatchesTransaction(
  dateIso: string,
  amount: number,
  description: string,
  tx: Transaction,
): boolean {
  if (!sameCalendarDay(dateIso, tx.date)) return false;
  if (!amountsClose(amount, tx.amount)) return false;
  const a = description.trim().toLowerCase();
  const b = (tx.title + " " + (tx.description ?? "")).trim().toLowerCase();
  if (a.length < 8) return a === b.slice(0, a.length) || b.includes(a);
  return b.includes(a.slice(0, 40)) || a.includes(b.slice(0, 40));
}

export function suggestInstallmentIdentifiers(description: string): string[] {
  const out: string[] = [];
  const t = description.trim();
  if (!t) return out;
  const firstWord = t.split(/\s+/)[0]?.replace(/[^\wÀ-ÿ0-9]/gi, "") ?? "";
  if (firstWord.length >= 3) out.push(firstWord);
  const cpf = t.match(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/);
  if (cpf) out.push(cpf[0].replace(/\D/g, ""));
  const cpf11 = t.match(/\b\d{11}\b/);
  if (cpf11 && !out.includes(cpf11[0])) out.push(cpf11[0]);
  const conta = t.match(/\bx{2,}\d{3,}\b/i) || t.match(/\b\d{4,6}-\d\b/);
  if (conta) out.push(conta[0]);
  return [...new Set(out.map((s) => s.trim()).filter(Boolean))];
}

export function addMonthsIso(isoDate: string, months: number): string {
  const d = new Date(isoDate);
  d.setMonth(d.getMonth() + months);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

export function findLinkedInstallmentInfo(
  dateIso: string,
  amount: number,
  description: string,
  transactions: Transaction[],
  plans: PurchaseInstallmentRecord[],
): { planId: string; planDesc: string; parcela: number } | null {
  for (const p of plans) {
    for (const txId of p.transacoesVinculadas) {
      const tx = transactions.find((t) => t.id === txId);
      if (tx && rowMatchesTransaction(dateIso, amount, description, tx)) {
        const parcela =
          p.parcelasPagas.length > 0 ? Math.max(...p.parcelasPagas) : p.parcelaAtual - 1;
        return { planId: p.id, planDesc: p.descricao, parcela: Math.max(1, parcela) };
      }
    }
  }
  return null;
}

export function findPendingInstallmentMatch(
  dateIso: string,
  amount: number,
  description: string,
  plans: PurchaseInstallmentRecord[],
): { planId: string; planDesc: string; parcela: number } | null {
  const descLower = description.toLowerCase();
  for (const p of plans) {
    if (p.status !== "em_andamento") continue;
    if (amount < p.valorParcelaMin || amount > p.valorParcelaMax) continue;
    for (const frag of p.identificadores) {
      if (!frag.trim()) continue;
      if (descLower.includes(frag.toLowerCase())) {
        return { planId: p.id, planDesc: p.descricao, parcela: p.parcelaAtual };
      }
    }
  }
  return null;
}
