import type { CreditInstallmentPlan, Transaction } from "./types";

export function parcelAmount(plan: CreditInstallmentPlan): number {
  if (!plan.totalParcels) return 0;
  return Math.round((plan.totalPurchaseAmount / plan.totalParcels) * 100) / 100;
}

/** Quantidade de parcelas ainda a pagar (inclui a próxima). */
export function remainingParcelsCount(plan: CreditInstallmentPlan): number {
  if (plan.settled) return 0;
  return Math.max(0, plan.totalParcels - plan.nextParcelNumber + 1);
}

export function remainingInstallmentAmount(t: Transaction): number {
  const p = t.creditInstallment;
  if (!p || p.settled) return 0;
  return Math.round(remainingParcelsCount(p) * parcelAmount(p) * 100) / 100;
}

/** Data de vencimento da parcela `parcelNumber` (1-based). */
function parcelDueDate(firstDueISO: string, parcelNumber: number): Date {
  const base = new Date(firstDueISO);
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setMonth(d.getMonth() + (parcelNumber - 1));
  return d;
}

export function isParcelDueInCurrentMonth(plan: CreditInstallmentPlan): boolean {
  if (plan.settled) return false;
  const due = parcelDueDate(plan.firstParcelDueDate, plan.nextParcelNumber);
  const now = new Date();
  return due.getFullYear() === now.getFullYear() && due.getMonth() === now.getMonth();
}

export function isLastParcelNext(plan: CreditInstallmentPlan): boolean {
  return !plan.settled && plan.nextParcelNumber === plan.totalParcels && plan.totalParcels > 0;
}

export function installmentBadgeLabel(plan: CreditInstallmentPlan): string {
  if (plan.settled) return "Quitado";
  return `${plan.nextParcelNumber}ª parcela de ${plan.totalParcels}`;
}
