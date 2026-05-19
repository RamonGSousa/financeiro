import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { Download, FileText, FileSpreadsheet } from "lucide-react";
import { Panel, PageHeader } from "@/components/Panel";
import { PeriodTabs } from "@/components/PeriodTabs";
import { Button } from "@/components/ui/button";
import { LineSeriesChart, BarSeriesChart, DonutChart } from "@/components/Charts";
import { CHART_EXPENSE_RED } from "@/lib/chartTheme";
import { useFinance } from "@/lib/store";
import {
  groupByCategory,
  groupByMonth,
  sumBy,
  useTransactions,
  type Period,
} from "@/lib/selectors";
import { excludeInternalTransfers } from "@/lib/accounting";
import { useSessionContaFilter } from "@/lib/sessionContaFilter";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";
import { fmtCurrency, fmtDate } from "@/lib/format";
import type { Transaction } from "@/lib/types";
import { toast } from "sonner";

export const Route = createFileRoute("/reports")({
  head: () => ({ meta: [{ title: "Relatórios — Finance Hub" }] }),
  component: Reports,
});

function Reports() {
  const [period, setPeriod] = useState<Period>("year");
  const contaFilter = useSessionContaFilter();
  const txs = useTransactions({ period, contaFilter });
  const investments = useFinance((s) => s.investments);
  const companyTab = useFinance((s) => s.appSettings?.companyTabName ?? "Empresa");

  const txsForMetrics = useMemo(() => excludeInternalTransfers(txs), [txs]);

  const byMonth = useMemo(() => groupByMonth(txs, 12, { excludeInternalTransfers: true }), [txs]);
  const byCat = useMemo(
    () => groupByCategory(txs, "expense", { excludeInternalTransfers: true }),
    [txs],
  );
  const businessRev = txsForMetrics
    .filter((t) => t.area === "business" && t.type === "income")
    .reduce((s, t) => s + t.amount, 0);
  const personalNet =
    sumBy(
      txsForMetrics.filter((t) => t.area === "personal"),
      "income",
    ) -
    sumBy(
      txsForMetrics.filter((t) => t.area === "personal"),
      "expense",
    );
  const businessNet =
    sumBy(
      txsForMetrics.filter((t) => t.area === "business"),
      "income",
    ) -
    sumBy(
      txsForMetrics.filter((t) => t.area === "business"),
      "expense",
    );

  type CashflowRow = (typeof byMonth)[number] & { cumulative: number };

  const cashflow = useMemo(
    () =>
      byMonth.reduce<CashflowRow[]>((acc, m, i) => {
        const prev = acc[i - 1]?.cumulative ?? 0;
        acc.push({ ...m, cumulative: prev + m.net });
        return acc;
      }, []),
    [byMonth],
  );

  const exportCSV = () => {
    const headers = [
      "Data",
      "Título",
      "Tipo",
      "Valor",
      "Área",
      "Categoria",
      "Status",
      "Recorrente",
      "Cliente",
      "Cartão",
    ];
    const rows = txs.map((t) => [
      fmtDate(t.date),
      t.title,
      t.type,
      t.amount.toFixed(2),
      t.area,
      t.category,
      t.status,
      t.recurring,
      t.client ?? "",
      t.cardType,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    download("relatorio-financeiro.csv", csv, "text/csv");
    toast.success("CSV baixado");
  };

  const exportJSON = () => {
    download(
      "relatorio-financeiro.json",
      JSON.stringify({ period, transactions: txs, investments }, null, 2),
      "application/json",
    );
    toast.success("JSON baixado");
  };

  const exportHTML = () => {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Relatório financeiro</title>
<style>body{font-family:Inter,system-ui;padding:40px;color:#111}h1{font-size:28px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{padding:8px;border-bottom:1px solid #eee;text-align:left;font-size:12px}.right{text-align:right}</style>
</head><body><h1>Relatório financeiro</h1><p>Período: ${period} · Gerado em ${new Date().toLocaleString("pt-BR")}</p>
<h3>Resumo</h3><ul><li>Pessoal líquido: ${fmtCurrency(personalNet)}</li><li>Empresa (${companyTab}) líquido: ${fmtCurrency(businessNet)}</li><li>Receita da empresa: ${fmtCurrency(businessRev)}</li></ul>
<h3>Transações (${txs.length})</h3>
<table><thead><tr><th>Data</th><th>Título</th><th>Área</th><th>Categoria</th><th class="right">Valor</th></tr></thead>
<tbody>${txs
      .slice(0, 200)
      .map(
        (t) =>
          `<tr><td>${fmtDate(t.date)}</td><td>${t.title}</td><td>${t.area}</td><td>${t.category}</td><td class="right">${t.type === "income" ? "+" : "−"}${fmtCurrency(t.amount)}</td></tr>`,
      )
      .join("")}</tbody></table>
<p style="margin-top:24px;color:#888;font-size:11px">Abra a caixa de diálogo Imprimir do navegador e salve como PDF.</p>
</body></html>`;
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
      setTimeout(() => w.print(), 400);
    }
    toast.success("Diálogo de impressão aberto");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
        description="Fluxo de caixa, comparações e exportações."
        action={
          <div className="flex flex-wrap items-center gap-2 justify-end">
            <ContaFilterSelect />
            <PeriodTabs value={period} onChange={setPeriod} />
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={exportCSV} className="gap-2">
          <FileSpreadsheet className="size-4" />
          Exportar CSV
        </Button>
        <Button variant="outline" size="sm" onClick={exportJSON} className="gap-2">
          <Download className="size-4" />
          Exportar JSON
        </Button>
        <Button size="sm" onClick={exportHTML} className="gap-2">
          <FileText className="size-4" />
          Imprimir / PDF
        </Button>
      </div>

      <Panel title="Fluxo de Caixa" description="Líquido mensal e acumulado">
        <LineSeriesChart
          data={cashflow}
          keys={[
            { key: "income", label: "Receita", color: "var(--color-chart-2)" },
            { key: "expense", label: "Despesa", color: CHART_EXPENSE_RED },
            { key: "cumulative", label: "Acumulado", color: "var(--color-chart-1)" },
          ]}
          height={320}
        />
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Panel title="Despesas por categoria">
          <DonutChart data={byCat.slice(0, 8)} height={280} expensePalette />
        </Panel>
        <Panel title={`Receita — ${companyTab}`}>
          <BarSeriesChart
            data={groupByMonth(
              txs.filter((t) => t.area === "business"),
              12,
              { excludeInternalTransfers: true },
            )}
            keys={[{ key: "income", label: "Receita", color: "var(--color-chart-2)" }]}
            height={280}
          />
        </Panel>
      </div>

      <Panel title="Pessoal vs Empresarial — Líquido">
        <BarSeriesChart
          data={comparison(txs)}
          keys={[
            { key: "personal", label: "Pessoal", color: "var(--color-chart-1)" },
            { key: "business", label: companyTab, color: "var(--color-chart-3)" },
          ]}
          height={260}
        />
      </Panel>
    </div>
  );
}

type ComparisonRow = { label: string; personal: number; business: number };

function comparison(txs: Transaction[]): ComparisonRow[] {
  const pool = excludeInternalTransfers(txs);
  const buckets: ComparisonRow[] = groupByMonth(pool, 8).map((b) => ({
    label: b.label,
    personal: 0,
    business: 0,
  }));
  const now = new Date();
  pool.forEach((t) => {
    if (t.area !== "personal" && t.area !== "business") return;
    const d = new Date(t.date);
    const idx = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
    const i = buckets.length - 1 - idx;
    if (i >= 0 && i < buckets.length) {
      const sign = t.type === "income" ? 1 : -1;
      buckets[i][t.area] += sign * t.amount;
    }
  });
  return buckets;
}

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
