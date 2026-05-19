import { TRANSFER_CATEGORY_LABEL } from "./bankAccounts";
import type { BankAccount, Transaction } from "./types";

export function isInternalTransfer(tx: Transaction): boolean {
  return Boolean(tx.transferenciaParId) && tx.category === TRANSFER_CATEGORY_LABEL;
}

/** Remove transferências internas dos totais de receita/despesa consolidados. */
export function excludeInternalTransfers(txs: Transaction[]): Transaction[] {
  return txs.filter((t) => !isInternalTransfer(t));
}

export function contaBalanceForDisplay(txs: Transaction[], contaId: string): number {
  return txs
    .filter((t) => t.contaId === contaId && !isInternalTransfer(t))
    .reduce((s, t) => s + (t.type === "income" ? t.amount : -t.amount), 0);
}

export function lastMovementDate(txs: Transaction[], contaId: string): string | null {
  const list = txs
    .filter((t) => t.contaId === contaId && !isInternalTransfer(t))
    .map((t) => t.date)
    .sort((a, b) => +new Date(b) - +new Date(a));
  return list[0] ?? null;
}

export function countTxsOnAccount(txs: Transaction[], contaId: string): number {
  return txs.filter((t) => t.contaId === contaId && !isInternalTransfer(t)).length;
}

export function contaLabel(accounts: BankAccount[], id: string): string {
  return accounts.find((a) => a.id === id)?.nome ?? id;
}

export function sameCalendarMonth(iso: string, ref: Date = new Date()): boolean {
  const d = new Date(iso);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth();
}

export function monthIncomeExpenseNet(
  txs: Transaction[],
  ref: Date = new Date(),
): { income: number; expense: number; net: number } {
  const pool = excludeInternalTransfers(txs).filter((t) => sameCalendarMonth(t.date, ref));
  let income = 0;
  let expense = 0;
  for (const t of pool) {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, net: income - expense };
}
