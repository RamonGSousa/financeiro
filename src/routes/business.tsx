import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import {
  TrendingUp,
  Briefcase,
  Users,
  Percent,
  Target,
  UserPlus,
  Upload,
  Trash2,
  UserX,
} from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { Panel, PageHeader } from "@/components/Panel";

import { AreaSeriesChart, BarSeriesChart, DonutChart } from "@/components/Charts";
import { CHART_EXPENSE_RED } from "@/lib/chartTheme";
import { TransactionDialog } from "@/components/TransactionDialog";
import { TransactionList } from "@/components/TransactionList";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  groupByCategory,
  groupByMonth,
  sumBy,
  useTransactions,
  type Period,
} from "@/lib/selectors";
import { useSessionContaFilter } from "@/lib/sessionContaFilter";
import { ContaFilterSelect } from "@/components/ContaFilterSelect";
import { useFinance } from "@/lib/store";
import type { ContractKind } from "@/lib/types";
import { fmtCurrency } from "@/lib/format";
import { toast } from "sonner";
import { InstallmentRecurringPanel } from "@/components/InstallmentRecurringPanel";

export const Route = createFileRoute("/business")({
  head: () => ({ meta: [{ title: "Empresa — Finance Hub" }] }),
  component: Business,
});

function Business() {
  const period: Period = "month";
  const contaFilter = useSessionContaFilter();
  const companyLabel = useFinance((s) => s.appSettings?.companyTabName || "Empresa");
  const clients = useFinance((s) => s.clients);
  const addClient = useFinance((s) => s.addClient);
  const updateClient = useFinance((s) => s.updateClient);
  const deleteClient = useFinance((s) => s.deleteClient);
  const addTransaction = useFinance((s) => s.addTransaction);

  const txs = useTransactions({ area: "business", period, contaFilter });
  const all = useTransactions({ area: "business", contaFilter });
  const recentOps = [...all].sort((a, b) => +new Date(b.date) - +new Date(a.date)).slice(0, 12);

  const revenue = sumBy(txs, "income", { excludeInternalTransfers: true });
  const costs = sumBy(txs, "expense", { excludeInternalTransfers: true });
  const profit = revenue - costs;
  const margin = revenue ? (profit / revenue) * 100 : 0;
  const mrr = clients.filter((c) => c.active).reduce((s, c) => s + c.monthlyValue, 0);
  const incomeTxs = txs.filter((t) => t.type === "income");
  const avgTicket = incomeTxs.length ? revenue / incomeTxs.length : 0;

  const monthly = groupByMonth(all, 8, { excludeInternalTransfers: true });
  const costsByCat = groupByCategory(txs, "expense", { excludeInternalTransfers: true }).slice(
    0,
    8,
  );

  const revenueByClient = Object.entries(
    incomeTxs.reduce<Record<string, number>>((acc, t) => {
      const k = t.client || "Demais";
      acc[k] = (acc[k] || 0) + t.amount;
      return acc;
    }, {}),
  )
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const quarters = quarterlyGrowth(all);

  const [clientOpen, setClientOpen] = useState(false);
  const [deactivateClient, setDeactivateClient] = useState<(typeof clients)[0] | null>(null);
  const [removeClient, setRemoveClient] = useState<(typeof clients)[0] | null>(null);
  const [cf, setCf] = useState({
    name: "",
    monthlyValue: "",
    contractKind: "recurring" as ContractKind,
    contractMonths: "12",
    totalContractValue: "",
  });

  const submitClient = () => {
    if (!cf.name.trim() || !cf.monthlyValue.trim()) {
      toast.error("Nome e valor mensal são obrigatórios");
      return;
    }
    const monthly = parseFloat(cf.monthlyValue.replace(",", "."));
    const months = cf.contractKind === "freelance" ? null : parseInt(cf.contractMonths, 10) || null;
    const total = cf.totalContractValue.trim()
      ? parseFloat(cf.totalContractValue.replace(",", "."))
      : months
        ? monthly * months
        : null;
    addClient({
      name: cf.name.trim(),
      monthlyValue: monthly,
      active: true,
      contractKind: cf.contractKind,
      contractMonths: months,
      totalContractValue: total,
    });
    addTransaction({
      title: `Contrato: ${cf.name.trim()}`,
      amount: monthly,
      type: "income",
      category: "Contratos",
      area: "business",
      paymentMethod: "Contrato",
      cardType: "none",
      status: "paid",
      recurring: cf.contractKind === "recurring",
      client: cf.name.trim(),
      date: new Date().toISOString(),
      contaId: "pj-corrente",
    });
    toast.success("Cliente e lançamento registrados");
    setClientOpen(false);
    setCf({
      name: "",
      monthlyValue: "",
      contractKind: "recurring",
      contractMonths: "12",
      totalContractValue: "",
    });
  };

  const confirmDeactivateClient = () => {
    if (!deactivateClient) return;
    updateClient(deactivateClient.id, { active: false });
    toast.success("Cliente desativado", {
      description: "Agora você pode excluir o cadastro, se desejar.",
    });
    setDeactivateClient(null);
  };

  const confirmRemoveClient = () => {
    if (!removeClient) return;
    if (removeClient.active) {
      toast.error("Não é possível remover", {
        description: "Desative o cliente antes de excluir.",
      });
      return;
    }
    deleteClient(removeClient.id);
    toast.success("Cliente removido");
    setRemoveClient(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={companyLabel}
        description="Receita, custos, contratos e clientes."
        action={
          <div className="flex flex-wrap gap-2 justify-end items-center">
            <ContaFilterSelect className="min-w-[200px]" />
            <Button variant="outline" size="sm" className="gap-2" asChild>
              <Link to="/extratos">
                <Upload className="size-4" />
                Importar extrato
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={() => setClientOpen(true)}
            >
              <UserPlus className="size-4" /> Novo cliente
            </Button>
            <TransactionDialog defaultArea="business" />
          </div>
        }
      />

      <Dialog open={!!deactivateClient} onOpenChange={(o) => !o && setDeactivateClient(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Desativar cliente?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            O contrato de <strong className="text-foreground">{deactivateClient?.name}</strong> será
            marcado como desativado. Lançamentos já registrados no histórico não são apagados.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeactivateClient(null)}>
              Cancelar
            </Button>
            <Button onClick={confirmDeactivateClient}>Desativar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removeClient} onOpenChange={(o) => !o && setRemoveClient(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir cliente?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Tem certeza que deseja excluir{" "}
            <strong className="text-foreground">{removeClient?.name}</strong> da lista? Esta ação
            não apaga lançamentos já registrados no histórico.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveClient(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={confirmRemoveClient}>
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={clientOpen} onOpenChange={setClientOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Cadastrar cliente</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div>
              <Label>Nome do cliente</Label>
              <Input
                value={cf.name}
                onChange={(e) => setCf({ ...cf, name: e.target.value })}
                placeholder="Empresa ou pessoa"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Valor mensal (R$)</Label>
                <Input
                  value={cf.monthlyValue}
                  onChange={(e) => setCf({ ...cf, monthlyValue: e.target.value })}
                  placeholder="Recorrente ou média"
                />
              </div>
              <div>
                <Label>Tipo de contrato</Label>
                <Select
                  value={cf.contractKind}
                  onValueChange={(v: ContractKind) => setCf({ ...cf, contractKind: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="recurring">Recorrente (mensal)</SelectItem>
                    <SelectItem value="freelance">Freelance / pontual</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            {cf.contractKind === "recurring" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Duração total (meses)</Label>
                  <Input
                    value={cf.contractMonths}
                    onChange={(e) => setCf({ ...cf, contractMonths: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Valor total fechado (opcional)</Label>
                  <Input
                    value={cf.totalContractValue}
                    onChange={(e) => setCf({ ...cf, totalContractValue: e.target.value })}
                    placeholder="Se souber o fechamento"
                  />
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Será criado um lançamento de receita com o valor mensal e aparecerá em operações
              recentes.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClientOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={submitClient}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard label="Receita" value={fmtCurrency(revenue)} icon={TrendingUp} accent="success" />
        <KpiCard
          label="Lucro líquido"
          value={fmtCurrency(profit)}
          icon={Briefcase}
          accent="primary"
        />
        <KpiCard
          label="Recorrência (MRR)"
          value={fmtCurrency(mrr)}
          hint="Soma contratos ativos"
          icon={Target}
          accent="primary"
        />
        <KpiCard label="Ticket médio" value={fmtCurrency(avgTicket)} icon={Users} />
        <KpiCard
          label="Margem"
          value={`${margin.toFixed(1)}%`}
          icon={Percent}
          accent={margin > 30 ? "success" : "warning"}
        />
        <KpiCard
          label="Clientes ativos"
          value={String(clients.filter((c) => c.active).length)}
          icon={Users}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Receita mensal"
          description="Receita, custos em vermelho e lucro"
          className="xl:col-span-2"
        >
          <AreaSeriesChart
            data={monthly}
            keys={[
              { key: "income", label: "Receita", color: "var(--color-chart-2)" },
              { key: "expense", label: "Custos", color: CHART_EXPENSE_RED },
              { key: "net", label: "Lucro", color: "var(--color-chart-1)" },
            ]}
            height={300}
          />
        </Panel>
        <Panel title="Custos operacionais" description="Por categoria">
          <DonutChart data={costsByCat} height={300} expensePalette />
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Receita por cliente"
          description="Originado dos lançamentos"
          className="xl:col-span-2"
        >
          <BarSeriesChart
            data={revenueByClient.map((r) => ({ label: r.name, value: r.value }))}
            keys={[{ key: "value", label: "Receita", color: "var(--color-chart-1)" }]}
            height={280}
          />
        </Panel>
        <Panel title="Lucro por trimestre" description="Últimos períodos">
          <BarSeriesChart
            data={quarters}
            keys={[{ key: "profit", label: "Lucro", color: "var(--color-chart-2)" }]}
            height={280}
          />
        </Panel>
      </div>

      <InstallmentRecurringPanel area="business" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel title="Clientes" description="Contratos e valores mensais">
          <ul className="divide-y divide-border">
            {clients.map((c) => {
              const months = c.contractMonths;
              const total =
                c.totalContractValue ??
                (months != null && months > 0 ? c.monthlyValue * months : null);
              return (
                <li key={c.id} className="py-3 flex items-start gap-3">
                  <div
                    className="size-9 rounded-lg grid place-items-center font-semibold text-xs shrink-0"
                    style={{ background: "var(--gradient-primary)" }}
                  >
                    {c.name
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{c.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {c.contractKind === "freelance"
                        ? "Freelance / pontual"
                        : `Contrato ${months ? `${months} meses` : "recorrente"}`}
                      {total != null && months ? (
                        <span className="block">
                          Total estimado: {fmtCurrency(total)} · {fmtCurrency(c.monthlyValue)}/mês
                        </span>
                      ) : (
                        <span className="block">{fmtCurrency(c.monthlyValue)}/mês</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      className={`text-sm font-semibold tabular-nums ${c.active ? "text-success" : "text-muted-foreground"}`}
                    >
                      {c.active ? "Ativo" : "Desativado"}
                    </div>
                    {c.active ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 gap-1 text-xs"
                        onClick={() => setDeactivateClient(c)}
                      >
                        <UserX className="size-3.5" />
                        Desativar
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Excluir ${c.name}`}
                        onClick={() => setRemoveClient(c)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {clients.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Nenhum cliente cadastrado.
            </p>
          )}
        </Panel>
        <Panel
          title="Operações recentes"
          description="Últimos lançamentos empresariais (todas as datas)"
        >
          <TransactionList items={recentOps} dense />
        </Panel>
      </div>
    </div>
  );
}

function quarterlyGrowth(txs: { date: string; type: string; amount: number }[]) {
  const now = new Date();
  const out: { label: string; profit: number }[] = [];
  for (let i = 3; i >= 0; i--) {
    const qStart = new Date(now.getFullYear(), now.getMonth() - i * 3 - 2, 1);
    const qEnd = new Date(now.getFullYear(), now.getMonth() - i * 3 + 1, 0);
    const inRange = txs.filter((t) => {
      const d = new Date(t.date);
      return d >= qStart && d <= qEnd;
    });
    const inc = inRange.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const exp = inRange.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const sliceYear = qEnd.getFullYear();
    const sliceQ = Math.floor(qEnd.getMonth() / 3) + 1;
    out.push({ label: `${sliceYear} · T${sliceQ}`, profit: inc - exp });
  }
  return out;
}
