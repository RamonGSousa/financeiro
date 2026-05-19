import { createFileRoute, Link } from "@tanstack/react-router";

import { Wallet, TrendingDown, PiggyBank, Receipt, Upload } from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { Panel, PageHeader } from "@/components/Panel";
import { AreaSeriesChart, BarSeriesChart, DonutChart } from "@/components/Charts";
import { CHART_EXPENSE_RED } from "@/lib/chartTheme";
import { TransactionDialog } from "@/components/TransactionDialog";
import { TransactionList } from "@/components/TransactionList";
import {
  groupByCategory,
  groupByMonth,
  sumBy,
  useTransactions,
  type Period,
} from "@/lib/selectors";
import { useSessionContaFilter } from "@/lib/sessionContaFilter";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";
import { Button } from "@/components/ui/button";
import { InstallmentRecurringPanel } from "@/components/InstallmentRecurringPanel";
import { fmtCurrency } from "@/lib/format";

export const Route = createFileRoute("/personal")({
  head: () => ({ meta: [{ title: "Pessoal — Finance Hub" }] }),
  component: Personal,
});

function Personal() {
  const period: Period = "month";
  const contaFilter = useSessionContaFilter();
  const txs = useTransactions({ area: "personal", period, contaFilter });
  const all = useTransactions({ area: "personal", contaFilter });
  const income = sumBy(txs, "income", { excludeInternalTransfers: true });
  const expense = sumBy(txs, "expense", { excludeInternalTransfers: true });
  const savings = income - expense;
  const weeks = 4;
  const weeklyAvg = expense / weeks;

  const cats = groupByCategory(txs, "expense", { excludeInternalTransfers: true });

  const monthly = groupByMonth(all, 8, { excludeInternalTransfers: true });
  const weekly = lastWeeksExpenses(all, 6);
  const avgSixWeeks = weekly.length ? weekly.reduce((s, w) => s + w.value, 0) / weekly.length : 0;

  const top3Expense = [...txs]
    .filter((t) => t.type === "expense")
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

  const weeklyTooltip = (
    <div className="space-y-2 text-left">
      <div className="font-medium border-b border-border pb-1">
        Três maiores despesas ({period === "month" ? "mês" : "período"})
      </div>
      {top3Expense.length === 0 ? (
        <span className="text-muted-foreground">Nenhuma despesa no período.</span>
      ) : (
        <ul className="space-y-1.5">
          {top3Expense.map((t) => (
            <li key={t.id} className="flex justify-between gap-4 tabular-nums">
              <span>
                <span className="text-foreground">{t.category}</span>
                <span className="text-muted-foreground block text-[10px] truncate max-w-[180px]">
                  {t.title}
                </span>
              </span>
              <span>{fmtCurrency(t.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const pendingList = all.filter((t) => t.status === "pending");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finanças pessoais"
        description="Salário, despesas, assinaturas e economia."
        action={
          <div className="flex flex-wrap gap-2 justify-end items-center">
            <ContaFilterSelect />
            <Button variant="outline" size="sm" className="gap-2" asChild>
              <Link to="/extratos">
                <Upload className="size-4" />
                Importar extrato
              </Link>
            </Button>
            <TransactionDialog defaultArea="personal" />
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Despesas totais"
          value={fmtCurrency(expense)}
          icon={TrendingDown}
          accent="destructive"
        />
        <KpiCard
          label="Economia no período"
          value={fmtCurrency(savings)}
          icon={PiggyBank}
          accent="success"
        />
        <KpiCard
          label="Média semanal"
          value={fmtCurrency(weeklyAvg)}
          icon={Receipt}
          hint="Gasto médio por semana (aprox.)"
          tooltipContent={weeklyTooltip}
        />
        <KpiCard
          label="Média nas 6 semanas"
          value={fmtCurrency(avgSixWeeks)}
          icon={Wallet}
          accent="primary"
          hint="Média de despesas por semana (últimas 6)"
          tooltipContent={weeklyTooltip}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel title="Evolução anual" description="Receita vs despesas" className="xl:col-span-2">
          <AreaSeriesChart
            data={monthly}
            keys={[
              { key: "income", label: "Receita", color: "var(--color-chart-2)" },
              { key: "expense", label: "Despesa", color: CHART_EXPENSE_RED },
            ]}
            height={280}
          />
        </Panel>
        <Panel title="Distribuição de despesas" description="Por categoria">
          <DonutChart data={cats.slice(0, 8)} height={280} expensePalette />
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel title="Despesas semanais" description="Últimas 6 semanas">
          <BarSeriesChart
            data={weekly}
            keys={[{ key: "value", label: "Despesas", color: CHART_EXPENSE_RED }]}
            height={240}
          />
        </Panel>
        <Panel title="Despesas mensais" description="Últimos meses" className="xl:col-span-2">
          <BarSeriesChart
            data={monthly}
            keys={[{ key: "expense", label: "Despesa", color: CHART_EXPENSE_RED }]}
            height={240}
          />
        </Panel>
      </div>

      <InstallmentRecurringPanel area="personal" />

      <Panel title="Pagamentos pendentes" description="Prioridade: o que falta pagar neste mês">
        <TransactionList items={pendingList.slice(0, 20)} dense />
      </Panel>

      <Panel
        title="Todas as transações"
        description={`${txs.length} lançamentos no período filtrado`}
      >
        <div className="max-h-[520px] overflow-y-auto scrollbar-thin pr-1">
          <TransactionList items={txs} />
        </div>
      </Panel>
    </div>
  );
}

function lastWeeksExpenses(txs: { date: string; type: string; amount: number }[], n: number) {
  const out: { label: string; value: number }[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const start = new Date(now);
    start.setDate(start.getDate() - (i + 1) * 7);
    const end = new Date(now);
    end.setDate(end.getDate() - i * 7);
    const value = txs
      .filter((t) => t.type === "expense" && new Date(t.date) >= start && new Date(t.date) < end)
      .reduce((s, t) => s + t.amount, 0);
    out.push({ label: `S${n - i}`, value });
  }
  return out;
}
