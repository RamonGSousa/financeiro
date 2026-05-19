import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Briefcase,
  PiggyBank,
  AlertCircle,
  Target,
  CreditCard,
} from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { Panel, PageHeader } from "@/components/Panel";
import { AreaSeriesChart, BarSeriesChart, DonutChart, LineSeriesChart } from "@/components/Charts";
import { CHART_EXPENSE_RED } from "@/lib/chartTheme";
import { useFinance } from "@/lib/store";
import {
  groupByCategory,
  groupByMonth,
  sumBy,
  useTransactions,
  type Period,
} from "@/lib/selectors";
import { fmtCurrency, fmtDate } from "@/lib/format";
import { motion } from "framer-motion";
import { remainingInstallmentAmount, remainingParcelsCount } from "@/lib/installmentUtils";
import {
  contaBalanceForDisplay,
  countTxsOnAccount,
  lastMovementDate,
  monthIncomeExpenseNet,
} from "@/lib/accounting";
import { useSessionContaFilter } from "@/lib/sessionContaFilter";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "Visão Geral — Finance Hub" }] }),
  component: Overview,
});

function Overview() {
  const period: Period = "month";
  const contaFilter = useSessionContaFilter();
  const txs = useTransactions({ period, contaFilter });
  const allTxs = useTransactions({ contaFilter });
  const investments = useFinance((s) => s.investments);
  const goals = useFinance((s) => s.goals);
  const companyLabel = useFinance((s) => s.appSettings?.companyTabName || "Empresa");
  const allStoredTx = useFinance((s) => s.transactions);
  const bankAccounts = useFinance((s) => s.bankAccounts);

  const installmentSummary = useMemo(() => {
    const open = allStoredTx.filter((t) => t.creditInstallment && !t.creditInstallment!.settled);
    let parcelsOpen = 0;
    let committed = 0;
    for (const t of open) {
      parcelsOpen += remainingParcelsCount(t.creditInstallment!);
      committed += remainingInstallmentAmount(t);
    }
    return { plans: open.length, parcelsOpen, committed };
  }, [allStoredTx]);

  const personalTx = txs.filter((t) => t.area === "personal");
  const businessTx = txs.filter((t) => t.area === "business");

  const income = sumBy(txs, "income", { excludeInternalTransfers: true });
  const expense = sumBy(txs, "expense", { excludeInternalTransfers: true });
  const personalNet =
    sumBy(personalTx, "income", { excludeInternalTransfers: true }) -
    sumBy(personalTx, "expense", { excludeInternalTransfers: true });
  const businessNet =
    sumBy(businessTx, "income", { excludeInternalTransfers: true }) -
    sumBy(businessTx, "expense", { excludeInternalTransfers: true });
  const totalInvestido = investments.reduce((s, i) => s + i.investedAmount, 0);
  const pendingTxs = txs.filter((t) => t.status === "pending" && t.type === "expense");
  const pending = pendingTxs.reduce((s, t) => s + t.amount, 0);
  const monthlySavings = (income - expense) / Math.max(1, monthsInPeriod(period));

  const correnteAccounts = useMemo(
    () => bankAccounts.filter((a) => a.tipo === "corrente"),
    [bankAccounts],
  );
  const saldoCorrenteConsolidado = useMemo(
    () => correnteAccounts.reduce((s, a) => s + contaBalanceForDisplay(allStoredTx, a.id), 0),
    [allStoredTx, correnteAccounts],
  );
  const monthConsolidated = useMemo(
    () => monthIncomeExpenseNet(allStoredTx, new Date()),
    [allStoredTx],
  );

  const monthly = groupByMonth(allTxs, 8, { excludeInternalTransfers: true });
  const stacked = groupByMonth(personalTx, 8, { excludeInternalTransfers: true }).map((m, i) => ({
    label: m.label,
    personal: sumBy(
      personalTx.filter((t) => sameMonth(t.date, i, 8)),
      "expense",
      { excludeInternalTransfers: true },
    ),
    business: sumBy(
      businessTx.filter((t) => sameMonth(t.date, i, 8)),
      "expense",
      { excludeInternalTransfers: true },
    ),
  }));
  const cat = groupByCategory(txs, "expense", { excludeInternalTransfers: true }).slice(0, 8);

  const investmentEvo = investments
    .slice()
    .sort((a, b) => +new Date(a.date) - +new Date(b.date))
    .reduce<{ label: string; total: number }[]>((acc, inv) => {
      const last = acc[acc.length - 1]?.total ?? 0;
      acc.push({
        label: new Date(inv.date).toLocaleDateString("pt-BR", { month: "short" }),
        total: last + inv.investedAmount,
      });
      return acc;
    }, []);

  const pendingTooltip = (
    <div className="space-y-2 text-left max-w-[280px]">
      <div className="font-medium border-b border-border pb-1">Despesas pendentes</div>
      {pendingTxs.length === 0 ? (
        <span className="text-muted-foreground">Nenhuma despesa pendente no período.</span>
      ) : (
        <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
          {pendingTxs.slice(0, 12).map((t) => (
            <li key={t.id} className="flex justify-between gap-3 tabular-nums">
              <span className="min-w-0">
                <span className="text-foreground block truncate">{t.title}</span>
                <span className="text-[10px] text-muted-foreground">{t.category}</span>
              </span>
              <span>{fmtCurrency(t.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const installmentTooltip = (
    <div className="space-y-2 text-left max-w-[280px]">
      <div className="font-medium border-b border-border pb-1">Parcelamento no cartão</div>
      <p className="text-xs text-muted-foreground">
        {installmentSummary.plans} compra(s) parcelada(s) ativa(s). Soma das parcelas ainda não
        pagas e valor restante estimado.
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Visão geral financeira"
        description={`Resumo por conta e consolidado · ${companyLabel}.`}
        action={<ContaFilterSelect />}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Saldo correntes (PJ+PF)"
          value={fmtCurrency(saldoCorrenteConsolidado)}
          icon={Wallet}
          accent="primary"
          hint="Soma das contas correntes"
        />
        <KpiCard
          label="Receitas do mês"
          value={fmtCurrency(monthConsolidated.income)}
          icon={DollarSign}
          accent="success"
          hint="Consolidado · sem transferências internas"
        />
        <KpiCard
          label="Saídas do mês"
          value={fmtCurrency(monthConsolidated.expense)}
          icon={TrendingDown}
          accent="destructive"
          hint="Consolidado · sem transferências internas"
        />
        <KpiCard
          label="Resultado do mês"
          value={fmtCurrency(monthConsolidated.net)}
          icon={TrendingUp}
          accent="primary"
          hint="Entradas − saídas"
        />
      </div>

      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">Pessoa Jurídica</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {bankAccounts
            .filter((a) => a.perfil === "pj")
            .map((a) => (
              <Panel
                key={a.id}
                title={a.nome}
                description={
                  a.tipo === "corrente"
                    ? "Saldo da conta"
                    : "Cartão · lançamentos manuais (sem fatura automática)"
                }
              >
                {a.tipo === "corrente" ? (
                  <div className="space-y-1">
                    <div className="text-2xl font-semibold tabular-nums">
                      {fmtCurrency(contaBalanceForDisplay(allStoredTx, a.id))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Última mov.:{" "}
                      {lastMovementDate(allStoredTx, a.id)
                        ? fmtDate(lastMovementDate(allStoredTx, a.id)!)
                        : "—"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">
                      {countTxsOnAccount(allStoredTx, a.id) === 0
                        ? "Sem lançamentos"
                        : `${countTxsOnAccount(allStoredTx, a.id)} lançamento(s) manual(is)`}
                    </div>
                    <p className="text-[11px] text-muted-foreground/80">
                      {/* TODO: implementar upload de fatura de cartão */}
                      Upload de fatura em breve.
                    </p>
                  </div>
                )}
              </Panel>
            ))}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-foreground mb-2">Pessoa Física</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {bankAccounts
            .filter((a) => a.perfil === "pf")
            .map((a) => (
              <Panel
                key={a.id}
                title={a.nome}
                description={
                  a.tipo === "corrente"
                    ? "Saldo da conta"
                    : "Cartão · lançamentos manuais (sem fatura automática)"
                }
              >
                {a.tipo === "corrente" ? (
                  <div className="space-y-1">
                    <div className="text-2xl font-semibold tabular-nums">
                      {fmtCurrency(contaBalanceForDisplay(allStoredTx, a.id))}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Última mov.:{" "}
                      {lastMovementDate(allStoredTx, a.id)
                        ? fmtDate(lastMovementDate(allStoredTx, a.id)!)
                        : "—"}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">
                      {countTxsOnAccount(allStoredTx, a.id) === 0
                        ? "Sem lançamentos"
                        : `${countTxsOnAccount(allStoredTx, a.id)} lançamento(s) manual(is)`}
                    </div>
                    <p className="text-[11px] text-muted-foreground/80">
                      {/* TODO: implementar upload de fatura de cartão */}
                      Upload de fatura em breve.
                    </p>
                  </div>
                )}
              </Panel>
            ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          label="Saldo pessoal (área)"
          value={fmtCurrency(personalNet)}
          icon={PiggyBank}
          accent="success"
          hint="Período · sem transferências internas"
        />
        <KpiCard
          label={`Saldo ${companyLabel} (área)`}
          value={fmtCurrency(businessNet)}
          icon={Briefcase}
          accent="primary"
          hint="Período · sem transferências internas"
        />
        <KpiCard
          label="Lucro líquido (período)"
          value={fmtCurrency(income - expense)}
          icon={TrendingUp}
          accent="success"
        />
        <KpiCard
          label="Receita (período)"
          value={fmtCurrency(income)}
          icon={DollarSign}
          accent="success"
        />
        <KpiCard
          label="Despesas (período)"
          value={fmtCurrency(expense)}
          icon={TrendingDown}
          accent="destructive"
        />
        <KpiCard
          label="Total investido"
          value={fmtCurrency(totalInvestido)}
          icon={Target}
          accent="primary"
        />
        <KpiCard
          label="Pendente"
          value={fmtCurrency(pending)}
          hint="Contas a pagar no período"
          icon={AlertCircle}
          accent="warning"
          tooltipContent={pendingTooltip}
        />
        <KpiCard
          label="Parcelas em aberto"
          value={String(installmentSummary.parcelsOpen)}
          hint="Cartão · parcelas restantes"
          icon={CreditCard}
          accent="primary"
          tooltipContent={installmentTooltip}
        />
        <KpiCard
          label="Parcelado no cartão"
          value={fmtCurrency(installmentSummary.committed)}
          hint="Valor restante a pagar"
          icon={CreditCard}
          accent="warning"
          tooltipContent={installmentTooltip}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Evolução financeira"
          description="Receita, despesas e líquido"
          className="xl:col-span-2"
        >
          <LineSeriesChart
            data={monthly}
            keys={[
              { key: "income", label: "Receita", color: "var(--color-chart-2)" },
              { key: "expense", label: "Despesa", color: CHART_EXPENSE_RED },
              { key: "net", label: "Líquido", color: "var(--color-chart-1)" },
            ]}
            height={300}
          />
        </Panel>
        <Panel title="Despesas por categoria" description="Para onde vai o dinheiro">
          <DonutChart data={cat} height={300} expensePalette />
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Receita vs despesas"
          description="Comparação mensal"
          className="xl:col-span-2"
        >
          <BarSeriesChart
            data={monthly}
            keys={[
              { key: "income", label: "Receita", color: "var(--color-chart-2)" },
              { key: "expense", label: "Despesa", color: CHART_EXPENSE_RED },
            ]}
            height={280}
          />
        </Panel>
        <Panel title="Pessoal vs empresa" description="Divisão de despesas">
          <BarSeriesChart
            data={stacked}
            stacked
            keys={[
              { key: "personal", label: "Pessoal", color: "var(--color-chart-1)" },
              { key: "business", label: companyLabel, color: "var(--color-chart-3)" },
            ]}
            height={280}
          />
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Evolução dos investimentos"
          description="Total investido acumulado"
          className="xl:col-span-2"
        >
          <AreaSeriesChart
            data={investmentEvo}
            keys={[{ key: "total", label: "Investido" }]}
            height={260}
          />
        </Panel>
        <Panel title="Economia mensal" description="Média no período selecionado">
          <div className="space-y-4">
            <div className="text-3xl font-semibold tabular-nums">{fmtCurrency(monthlySavings)}</div>
            <div className="h-2 rounded-full bg-white/5 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, Math.max(0, (monthlySavings / 3000) * 100))}%` }}
                transition={{ duration: 0.8 }}
                className="h-full rounded-full"
                style={{ background: "var(--gradient-primary)" }}
              />
            </div>
            <p className="text-xs text-muted-foreground">Referência visual: R$ 3.000 / mês</p>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Panel
          title="Transações recentes"
          description="Últimas atividades"
          className="lg:col-span-2"
        >
          <ul className="divide-y divide-border">
            {txs.slice(0, 8).map((t) => (
              <li key={t.id} className="py-3 flex items-center gap-3">
                <div
                  className={`size-9 rounded-lg grid place-items-center ${t.type === "income" ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"}`}
                >
                  {t.type === "income" ? (
                    <TrendingUp className="size-4" />
                  ) : (
                    <TrendingDown className="size-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">{t.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {t.category} · {fmtDate(t.date)} ·{" "}
                    {bankAccounts.find((x) => x.id === t.contaId)?.nome ?? t.contaId} ·{" "}
                    {t.area === "personal" ? "Pessoal" : companyLabel}
                  </div>
                </div>
                <div
                  className={`text-sm font-semibold tabular-nums ${t.type === "income" ? "text-success" : "text-foreground"}`}
                >
                  {t.type === "income" ? "+" : "−"}
                  {fmtCurrency(t.amount)}
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Progresso de metas" description="Marcos">
          <ul className="space-y-4">
            {goals.slice(0, 4).map((g) => {
              const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
              return (
                <li key={g.id}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="font-medium">{g.title}</span>
                    <span className="text-muted-foreground tabular-nums">{pct.toFixed(0)}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, background: "var(--gradient-primary)" }}
                    />
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1 tabular-nums">
                    {fmtCurrency(g.currentAmount)} / {fmtCurrency(g.targetAmount)}
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function monthsInPeriod(p: Period) {
  return p === "week" ? 0.25 : p === "month" ? 1 : p === "quarter" ? 3 : p === "semester" ? 6 : 12;
}
function sameMonth(iso: string, idxFromNow: number, total: number) {
  const d = new Date(iso);
  const target = new Date();
  target.setMonth(target.getMonth() - (total - 1 - idxFromNow));
  return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
}
