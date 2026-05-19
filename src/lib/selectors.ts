import { useMemo } from "react";
import { excludeInternalTransfers } from "./accounting";
import { useFinance } from "./store";
import type { Area, Transaction } from "./types";
import type { ContaFilterValue } from "./sessionContaFilter";

/** Referência estável: nunca use `[]` literal num seletor Zustand (cada leitura = novo array → loop React #185). */
export const EMPTY_TRANSACTIONS: Transaction[] = [];

export type Period = "week" | "month" | "quarter" | "semester" | "year";

const periodCutoff = (p: Period) => {
  const d = new Date();
  switch (p) {
    case "week":
      d.setDate(d.getDate() - 7);
      break;
    case "month":
      d.setMonth(d.getMonth() - 1);
      break;
    case "quarter":
      d.setMonth(d.getMonth() - 3);
      break;
    case "semester":
      d.setMonth(d.getMonth() - 6);
      break;
    case "year":
      d.setFullYear(d.getFullYear() - 1);
      break;
  }
  return d;
};

export const useTransactions = (
  opts: { area?: Area; period?: Period; contaFilter?: ContaFilterValue } = {},
) => {
  const txs = useFinance((s) =>
    Array.isArray(s.transactions) ? s.transactions : EMPTY_TRANSACTIONS,
  );
  return useMemo(() => {
    let r = txs;
    if (opts.area) r = r.filter((t) => t.area === opts.area);
    if (opts.period) {
      const cut = periodCutoff(opts.period);
      r = r.filter((t) => new Date(t.date) >= cut);
    }
    if (opts.contaFilter && opts.contaFilter !== "all") {
      r = r.filter((t) => t.contaId === opts.contaFilter);
    }
    return r.slice().sort((a, b) => +new Date(b.date) - +new Date(a.date));
  }, [txs, opts.area, opts.period, opts.contaFilter]);
};

export const sumBy = (
  txs: Transaction[],
  type: "income" | "expense",
  opts?: { excludeInternalTransfers?: boolean },
) => {
  const pool = opts?.excludeInternalTransfers ? excludeInternalTransfers(txs) : txs;
  return pool.filter((t) => t.type === type).reduce((s, t) => s + t.amount, 0);
};

export const groupByMonth = (
  txs: Transaction[],
  months = 8,
  opts?: { excludeInternalTransfers?: boolean },
) => {
  const pool = opts?.excludeInternalTransfers ? excludeInternalTransfers(txs) : txs;
  const now = new Date();
  const buckets: { key: string; label: string; income: number; expense: number; net: number }[] =
    [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const label = d.toLocaleDateString("pt-BR", { month: "short" });
    buckets.push({ key, label, income: 0, expense: 0, net: 0 });
  }
  pool.forEach((t) => {
    const d = new Date(t.date);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const b = buckets.find((x) => x.key === key);
    if (b) {
      if (t.type === "income") b.income += t.amount;
      else b.expense += t.amount;
      b.net = b.income - b.expense;
    }
  });
  return buckets;
};

export const groupByCategory = (
  txs: Transaction[],
  type: "income" | "expense" = "expense",
  opts?: { excludeInternalTransfers?: boolean },
) => {
  const pool = opts?.excludeInternalTransfers ? excludeInternalTransfers(txs) : txs;
  const map = new Map<string, number>();
  pool
    .filter((t) => t.type === type)
    .forEach((t) => {
      map.set(t.category, (map.get(t.category) || 0) + t.amount);
    });
  return Array.from(map.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
};
