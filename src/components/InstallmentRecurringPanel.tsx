import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/Panel";
import { useFinance } from "@/lib/store";
import type { Area, Transaction } from "@/lib/types";
import { fmtCurrency, fmtDate } from "@/lib/format";
import {
  installmentBadgeLabel,
  isLastParcelNext,
  isParcelDueInCurrentMonth,
  parcelAmount,
  remainingInstallmentAmount,
  remainingParcelsCount,
} from "@/lib/installmentUtils";
import { toast } from "sonner";
import { CreditCard } from "lucide-react";

function registerPayment(
  tx: Transaction,
  updateTransaction: (id: string, p: Partial<Transaction>) => void,
) {
  const p = tx.creditInstallment;
  if (!p || p.settled) return;
  const next = p.nextParcelNumber + 1;
  if (next > p.totalParcels) {
    updateTransaction(tx.id, {
      creditInstallment: { ...p, settled: true },
      installment: { current: p.totalParcels, total: p.totalParcels },
    });
    toast.success("Parcelamento quitado", { description: tx.title });
  } else {
    updateTransaction(tx.id, {
      creditInstallment: { ...p, nextParcelNumber: next },
      installment: { current: next, total: p.totalParcels },
    });
    toast.success("Pagamento registrado", {
      description: `${tx.title} — parcela ${next - 1} paga.`,
    });
  }
}

export function InstallmentRecurringPanel({ area }: { area: Area }) {
  const transactions = useFinance((s) => s.transactions);
  const creditCards = useFinance((s) => s.creditCards);
  const updateTransaction = useFinance((s) => s.updateTransaction);

  const recurringExpenses = useMemo(
    () => transactions.filter((t) => t.area === area && t.type === "expense" && t.recurring),
    [transactions, area],
  );

  const activeInstallments = recurringExpenses.filter(
    (t) => t.creditInstallment && !t.creditInstallment.settled,
  );
  const completed = recurringExpenses.filter((t) => t.creditInstallment?.settled);
  const simpleRecurring = recurringExpenses.filter((t) => !t.creditInstallment);

  const [editParcelId, setEditParcelId] = useState<string | null>(null);
  const [editParcelVal, setEditParcelVal] = useState("");

  const cardLabel = (ref: string | undefined) => {
    if (!ref || ref === "none") return null;
    const c = creditCards.find((x) => x.id === ref);
    return c ? `${c.name} ·••• ${c.lastFour}` : ref;
  };

  const applyParcelEdit = (tx: Transaction) => {
    const p = tx.creditInstallment;
    if (!p) return;
    const n = parseInt(editParcelVal, 10);
    if (!Number.isFinite(n) || n < 1 || n > p.totalParcels) {
      toast.error("Parcela inválida", {
        description: `Use um número entre 1 e ${p.totalParcels}.`,
      });
      return;
    }
    updateTransaction(tx.id, {
      creditInstallment: { ...p, nextParcelNumber: n },
      installment: { current: n, total: p.totalParcels },
    });
    setEditParcelId(null);
    toast.success("Parcela atual atualizada");
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Compras parceladas no cartão"
        description="Controle de parcelas, pagamentos e vencimentos"
      >
        {activeInstallments.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            Nenhuma compra parcelada ativa. Use &quot;Compra parcelada&quot; em Nova transação.
          </p>
        ) : (
          <ul className="space-y-4">
            {activeInstallments.map((t) => {
              const p = t.creditInstallment!;
              const per = parcelAmount(p);
              const remaining = remainingInstallmentAmount(t);
              const remainCount = remainingParcelsCount(p);
              const dueSoon = isParcelDueInCurrentMonth(p);
              const lastNext = isLastParcelNext(p);
              const pct =
                p.totalParcels > 0
                  ? Math.min(100, ((p.nextParcelNumber - 1) / p.totalParcels) * 100)
                  : 0;

              return (
                <li
                  key={t.id}
                  className={`rounded-xl border p-4 space-y-3 transition-colors ${
                    lastNext
                      ? "border-primary/50 bg-primary/5 ring-1 ring-primary/30"
                      : dueSoon
                        ? "border-warning/40 bg-warning/5"
                        : "border-border bg-white/[0.02]"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium truncate">{t.title}</span>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {installmentBadgeLabel(p)}
                        </Badge>
                        {dueSoon && (
                          <Badge className="text-[10px] py-0 bg-warning/20 text-warning border-warning/30">
                            vence neste mês
                          </Badge>
                        )}
                        {lastNext && (
                          <Badge className="text-[10px] py-0 bg-primary/20 text-primary border-primary/30">
                            última parcela próxima
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                        <span>{t.category}</span>
                        <span>· 1ª parcela: {fmtDate(p.firstParcelDueDate)}</span>
                        {cardLabel(p.cardRef) && (
                          <span className="inline-flex items-center gap-1">
                            · <CreditCard className="size-3 inline" /> {cardLabel(p.cardRef)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-sm shrink-0">
                      <div className="tabular-nums font-semibold">{fmtCurrency(per)}/mês</div>
                      <div className="text-xs text-muted-foreground">
                        Restante: {fmtCurrency(remaining)} ({remainCount} parcela
                        {remainCount !== 1 ? "s" : ""})
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] uppercase tracking-wide text-muted-foreground">
                      <span>Progresso</span>
                      <span className="tabular-nums">
                        {p.nextParcelNumber - 1} de {p.totalParcels} pagas
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          background: "var(--gradient-primary)",
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end gap-2 pt-1">
                    <Button size="sm" onClick={() => registerPayment(t, updateTransaction)}>
                      Registrar pagamento do mês
                    </Button>
                    {editParcelId === t.id ? (
                      <div className="flex flex-wrap items-end gap-2">
                        <div>
                          <Label className="text-[10px]">Próxima parcela (nº)</Label>
                          <Input
                            className="h-8 w-20"
                            value={editParcelVal}
                            onChange={(e) => setEditParcelVal(e.target.value)}
                            inputMode="numeric"
                          />
                        </div>
                        <Button size="sm" variant="secondary" onClick={() => applyParcelEdit(t)}>
                          OK
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditParcelId(null)}>
                          Cancelar
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditParcelId(t.id);
                          setEditParcelVal(String(p.nextParcelNumber));
                        }}
                      >
                        Corrigir nº da parcela
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {simpleRecurring.length > 0 && (
        <Panel title="Outros gastos recorrentes" description="Sem plano de parcelas no cartão">
          <ul className="divide-y divide-border">
            {simpleRecurring.map((t) => (
              <li key={t.id} className="py-2.5 flex items-center gap-3 text-sm">
                <span className="flex-1 min-w-0 truncate font-medium">{t.title}</span>
                <Badge variant="outline" className="text-[10px] shrink-0">
                  recorrente
                </Badge>
                <span className="tabular-nums text-muted-foreground shrink-0">
                  {fmtCurrency(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {completed.length > 0 && (
        <Panel title="Parcelamentos concluídos" description="Compras quitadas no cartão">
          <ul className="divide-y divide-border">
            {completed.map((t) => {
              const p = t.creditInstallment!;
              return (
                <li key={t.id} className="py-2.5 flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium flex-1 min-w-0 truncate">{t.title}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    Quitado · {p.totalParcels} parcelas
                  </Badge>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    Total {fmtCurrency(p.totalPurchaseAmount)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
