import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useFinance } from "@/lib/store";
import type { Transaction } from "@/lib/types";
import { fmtCurrency, fmtDate } from "@/lib/format";
import { installmentBadgeLabel } from "@/lib/installmentUtils";
import { contaLabel, isInternalTransfer } from "@/lib/accounting";

export function TransactionList({
  items,
  dense = false,
}: {
  items: Transaction[];
  dense?: boolean;
}) {
  const remove = useFinance((s) => s.deleteTransaction);
  const bankAccounts = useFinance((s) => s.bankAccounts);
  if (!items.length)
    return (
      <p className="text-sm text-muted-foreground py-8 text-center">Nenhuma transação ainda.</p>
    );
  return (
    <ul className="divide-y divide-border">
      {items.map((t) => (
        <li key={t.id} className={`flex items-center gap-3 ${dense ? "py-2.5" : "py-3"}`}>
          <div
            className={`size-8 rounded-lg grid place-items-center text-xs font-semibold ${
              t.type === "income"
                ? "bg-success/15 text-success"
                : "bg-destructive/15 text-destructive"
            }`}
          >
            {t.type === "income" ? "+" : "−"}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate flex items-center gap-2 flex-wrap">
              {t.title}
              {isInternalTransfer(t) && t.counterpartyContaId && (
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 border-primary/40 text-primary"
                >
                  Transferência interna ↔ {contaLabel(bankAccounts, t.counterpartyContaId)}
                </Badge>
              )}
              {t.recurring && !t.creditInstallment && (
                <Badge variant="outline" className="text-[10px] py-0">
                  recorrente
                </Badge>
              )}
              {t.creditInstallment && (
                <Badge
                  variant="outline"
                  className="text-[10px] py-0 border-primary/30 text-primary"
                >
                  {installmentBadgeLabel(t.creditInstallment)}
                </Badge>
              )}
              {t.status === "pending" && (
                <Badge className="text-[10px] py-0 bg-warning/20 text-warning border-warning/30">
                  pendente
                </Badge>
              )}
            </div>
            <div className="text-xs text-muted-foreground truncate">
              {t.category}
              {t.client ? ` · ${t.client}` : ""} · {fmtDate(t.date)}
            </div>
          </div>
          <div
            className={`text-sm font-semibold tabular-nums ${t.type === "income" ? "text-success" : ""}`}
          >
            {t.type === "income" ? "+" : "−"}
            {fmtCurrency(t.amount)}
          </div>
          <button
            onClick={() => remove(t.id)}
            className="opacity-50 hover:opacity-100 hover:text-destructive transition"
            aria-label="Excluir"
          >
            <Trash2 className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
