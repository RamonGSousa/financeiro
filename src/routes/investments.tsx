import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, TrendingUp, Layers, Trash2, Sparkles, Pencil } from "lucide-react";
import { KpiCard } from "@/components/KpiCard";
import { Panel, PageHeader } from "@/components/Panel";
import { AreaSeriesChart, DonutChart, BarSeriesChart } from "@/components/Charts";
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
import { Textarea } from "@/components/ui/textarea";
import { useFinance } from "@/lib/store";
import type { Investment } from "@/lib/types";
import { fmtCurrency, fmtDate, fmtPct } from "@/lib/format";
import { toast } from "sonner";

const CATEGORIAS = [
  "Renda fixa",
  "Fundos imobiliários (FII)",
  "Ações",
  "Tesouro Direto",
  "Fundos de investimento",
  "Criptoativos",
  "Exterior / dólar",
  "Outros",
] as const;

type InvFormState = {
  assetName: string;
  category: string;
  investedAmount: string;
  profitability: string;
  objective: string;
  notes: string;
  quantity: string;
  dividendPerCota: string;
  date: string;
};

export const Route = createFileRoute("/investments")({
  head: () => ({ meta: [{ title: "Investimentos — Finance Hub" }] }),
  component: Investments,
});

function rentabilidadeExibida(inv: Investment): number {
  const invVal = inv.investedAmount;
  const q = inv.quantity ?? 0;
  const d = inv.dividendPerCota ?? 0;
  if (inv.category === "Fundos imobiliários (FII)" && invVal > 0 && q > 0 && d > 0) {
    return ((d * q * 12) / invVal) * 100;
  }
  return inv.profitability;
}

export function Investments() {
  const investments = useFinance((s) => s.investments);
  const add = useFinance((s) => s.addInvestment);
  const update = useFinance((s) => s.updateInvestment);
  const del = useFinance((s) => s.deleteInvestment);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Investment | null>(null);
  const [form, setForm] = useState<InvFormState>({
    assetName: "",
    category: CATEGORIAS[0],
    investedAmount: "",
    profitability: "",
    objective: "",
    notes: "",
    quantity: "",
    dividendPerCota: "",
    date: new Date().toISOString().slice(0, 10),
  });

  const total = investments.reduce((s, i) => s + i.investedAmount, 0);
  const yields = investments.map(rentabilidadeExibida);
  const avgProf = yields.length ? yields.reduce((s, y) => s + y, 0) / yields.length : 0;
  const estReturn = investments.reduce(
    (s, i) => s + i.investedAmount * (rentabilidadeExibida(i) / 100),
    0,
  );

  const allocation = Object.entries(
    investments.reduce<Record<string, number>>((acc, i) => {
      acc[i.category] = (acc[i.category] || 0) + i.investedAmount;
      return acc;
    }, {}),
  ).map(([name, value]) => ({ name, value }));

  const evo = investments
    .slice()
    .sort((a, b) => +new Date(a.date) - +new Date(b.date))
    .reduce<{ label: string; total: number }[]>((acc, inv) => {
      const last = acc[acc.length - 1]?.total ?? 0;
      acc.push({
        label: new Date(inv.date).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }),
        total: last + inv.investedAmount,
      });
      return acc;
    }, []);

  const monthly = monthlyContributions(investments);

  const openNew = () => {
    setEditing(null);
    setForm({
      assetName: "",
      category: CATEGORIAS[0],
      investedAmount: "",
      profitability: "",
      objective: "",
      notes: "",
      quantity: "",
      dividendPerCota: "",
      date: new Date().toISOString().slice(0, 10),
    });
    setOpen(true);
  };

  const openEdit = (inv: Investment) => {
    setEditing(inv);
    setOpen(true);
    const cat = (CATEGORIAS as readonly string[]).includes(inv.category) ? inv.category : "Outros";
    setForm({
      assetName: inv.assetName,
      category: cat,
      investedAmount: String(inv.investedAmount),
      profitability: String(inv.profitability),
      objective: inv.objective ?? "",
      notes: inv.notes ?? "",
      quantity: inv.quantity != null ? String(inv.quantity) : "",
      dividendPerCota: inv.dividendPerCota != null ? String(inv.dividendPerCota) : "",
      date: new Date(inv.date).toISOString().slice(0, 10),
    });
    setOpen(true);
  };

  const submit = () => {
    if (!form.assetName || !form.investedAmount) {
      toast.error("Nome do ativo e valor investido são obrigatórios");
      return;
    }
    const invested = parseFloat(form.investedAmount.replace(",", "."));
    const qty = parseFloat(form.quantity.replace(",", ".")) || 0;
    const div = parseFloat(form.dividendPerCota.replace(",", ".")) || 0;
    let profitability = parseFloat(form.profitability.replace(",", ".")) || 0;
    if (form.category === "Fundos imobiliários (FII)" && invested > 0 && qty > 0 && div > 0) {
      profitability = ((div * qty * 12) / invested) * 100;
    }
    const payload = {
      assetName: form.assetName.trim(),
      category: form.category,
      investedAmount: invested,
      profitability,
      objective: form.objective.trim() || undefined,
      notes: form.notes.trim() || undefined,
      quantity: qty || undefined,
      dividendPerCota: div || undefined,
      date: new Date(form.date).toISOString(),
    };
    if (editing) {
      update(editing.id, payload);
      toast.success("Investimento atualizado");
    } else {
      add(payload);
      toast.success("Investimento registrado");
    }
    setOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investimentos"
        description="Somente ativos financeiros de mercado. Despesas ou reinvestimento no negócio registre em Transações (área empresa)."
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <Button
              size="sm"
              className="gap-2"
              onClick={() => {
                openNew();
                setOpen(true);
              }}
            >
              <Plus className="size-4" />
              Adicionar ativo
            </Button>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editing ? "Editar investimento" : "Novo investimento"}</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label className="text-xs">Nome do ativo</Label>
                  <Input
                    value={form.assetName}
                    onChange={(e) => setForm({ ...form, assetName: e.target.value })}
                    placeholder="Ex.: KNCR11"
                  />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs">Classe</Label>
                  <Select
                    value={form.category}
                    onValueChange={(v) => setForm({ ...form, category: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIAS.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Valor investido (R$)</Label>
                  <Input
                    value={form.investedAmount}
                    onChange={(e) => setForm({ ...form, investedAmount: e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-xs">Data da posição</Label>
                  <Input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                  />
                </div>
                {form.category === "Fundos imobiliários (FII)" && (
                  <>
                    <div>
                      <Label className="text-xs">Quantidade de cotas</Label>
                      <Input
                        value={form.quantity}
                        onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                        placeholder="Ex.: 100"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Dividendo por cota (R$/mês)</Label>
                      <Input
                        value={form.dividendPerCota}
                        onChange={(e) => setForm({ ...form, dividendPerCota: e.target.value })}
                        placeholder="Último provento mensal por cota"
                      />
                    </div>
                    <p className="col-span-2 text-[11px] text-muted-foreground leading-snug">
                      A rentabilidade anual estimada é calculada automaticamente: (provento/cota ×
                      cotas × 12) ÷ valor investido.
                    </p>
                  </>
                )}
                <div className="col-span-2">
                  <Label className="text-xs">
                    Rentabilidade % a.a. (opcional se FII completo acima)
                  </Label>
                  <Input
                    value={form.profitability}
                    onChange={(e) => setForm({ ...form, profitability: e.target.value })}
                    placeholder="Preencha manualmente se não for FII"
                  />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs">Objetivo (opcional)</Label>
                  <Input
                    value={form.objective}
                    onChange={(e) => setForm({ ...form, objective: e.target.value })}
                  />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs">Observações</Label>
                  <Textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={submit}>Salvar</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total investido"
          value={fmtCurrency(total)}
          icon={TrendingUp}
          accent="primary"
        />
        <KpiCard label="Quantidade de ativos" value={String(investments.length)} icon={Layers} />
        <KpiCard
          label="Rentabilidade média"
          value={fmtPct(avgProf)}
          accent={avgProf >= 0 ? "success" : "destructive"}
          icon={Sparkles}
        />
        <KpiCard
          label="Retorno anual estimado"
          value={fmtCurrency(estReturn)}
          accent="success"
          icon={TrendingUp}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Panel
          title="Evolução dos investimentos"
          description="Aportes acumulados"
          className="xl:col-span-2"
        >
          <AreaSeriesChart data={evo} keys={[{ key: "total", label: "Investido" }]} height={300} />
        </Panel>
        <Panel title="Alocação" description="Por classe">
          <DonutChart data={allocation} height={300} />
        </Panel>
      </div>

      <Panel title="Aportes por mês" description="Valores investidos no mês">
        <BarSeriesChart
          data={monthly}
          keys={[{ key: "value", label: "Aporte", color: "var(--color-chart-2)" }]}
          height={240}
        />
      </Panel>

      <Panel title="Carteira">
        {investments.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            Nenhum investimento cadastrado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground uppercase tracking-wider">
                <tr className="text-left">
                  <th className="py-2.5">Ativo</th>
                  <th>Classe</th>
                  <th>Investido</th>
                  <th>Rentab. a.a.</th>
                  <th>FII: R$/cota</th>
                  <th>Data</th>
                  <th className="w-24"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {investments.map((i) => {
                  const y = rentabilidadeExibida(i);
                  return (
                    <tr key={i.id} className="hover:bg-white/[0.02] transition">
                      <td className="py-3 font-medium">
                        {i.assetName}
                        <div className="text-xs text-muted-foreground">{i.objective}</div>
                      </td>
                      <td>
                        <span className="text-xs px-2 py-1 rounded-md bg-white/[0.04] border border-border">
                          {i.category}
                        </span>
                      </td>
                      <td className="tabular-nums">{fmtCurrency(i.investedAmount)}</td>
                      <td
                        className={`tabular-nums font-medium ${y >= 0 ? "text-success" : "text-destructive"}`}
                      >
                        {fmtPct(y)}
                      </td>
                      <td className="text-xs text-muted-foreground tabular-nums">
                        {i.dividendPerCota != null ? fmtCurrency(i.dividendPerCota) : "—"}
                        {i.quantity != null ? ` × ${i.quantity} cotas` : ""}
                      </td>
                      <td className="text-muted-foreground">{fmtDate(i.date)}</td>
                      <td>
                        <div className="flex gap-1 justify-end">
                          <button
                            type="button"
                            className="p-2 rounded-md hover:bg-white/[0.06]"
                            onClick={() => openEdit(i)}
                            aria-label="Editar"
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            className="p-2 rounded-md hover:text-destructive"
                            onClick={() => del(i.id)}
                            aria-label="Excluir"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function monthlyContributions(invs: Investment[]) {
  const out: { label: string; value: number }[] = [];
  const now = new Date();
  for (let i = 7; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = invs
      .filter((x) => {
        const dt = new Date(x.date);
        return dt.getFullYear() === d.getFullYear() && dt.getMonth() === d.getMonth();
      })
      .reduce((s, x) => s + x.investedAmount, 0);
    out.push({ label: d.toLocaleDateString("pt-BR", { month: "short" }), value });
  }
  return out;
}
