import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Plus, Target, Trash2 } from "lucide-react";
import { Panel, PageHeader } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { useFinance } from "@/lib/store";
import { GOAL_CATEGORY_OPTIONS } from "@/lib/types";
import { fmtCurrency, fmtDate } from "@/lib/format";
import { toast } from "sonner";
import { motion } from "framer-motion";

export const Route = createFileRoute("/goals")({
  head: () => ({ meta: [{ title: "Metas — Finance Hub" }] }),
  component: Metas,
});

function categoryLabel(slug: string) {
  return GOAL_CATEGORY_OPTIONS.find((o) => o.value === slug)?.label ?? slug;
}

function Metas() {
  const goals = useFinance((s) => s.goals);
  const add = useFinance((s) => s.addGoal);
  const update = useFinance((s) => s.updateGoal);
  const del = useFinance((s) => s.deleteGoal);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    targetAmount: "",
    currentAmount: "0",
    deadline: new Date().toISOString().slice(0, 10),
    category: GOAL_CATEGORY_OPTIONS[0].value,
  });

  const submit = () => {
    if (!form.title || !form.targetAmount) {
      toast.error("Título e valor da meta são obrigatórios");
      return;
    }
    add({
      title: form.title,
      targetAmount: parseFloat(form.targetAmount),
      currentAmount: parseFloat(form.currentAmount || "0"),
      deadline: new Date(form.deadline).toISOString(),
      category: form.category,
    });
    toast.success("Meta criada");
    setOpen(false);
    setForm({ ...form, title: "", targetAmount: "", currentAmount: "0" });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metas financeiras"
        description="A categoria só agrupa o tipo de objetivo (viagem, empresa, reserva…). Use a lista abaixo como referência."
        action={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-2">
                <Plus className="size-4" />
                Nova meta
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nova meta</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label className="text-xs">Título</Label>
                  <Input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Ex.: Reserva de emergência"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Valor da meta</Label>
                    <Input
                      type="number"
                      value={form.targetAmount}
                      onChange={(e) => setForm({ ...form, targetAmount: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Já guardado</Label>
                    <Input
                      type="number"
                      value={form.currentAmount}
                      onChange={(e) => setForm({ ...form, currentAmount: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-xs">Prazo desejado</Label>
                    <Input
                      type="date"
                      value={form.deadline}
                      onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Categoria da meta</Label>
                    <Select
                      value={form.category}
                      onValueChange={(v) => setForm({ ...form, category: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {GOAL_CATEGORY_OPTIONS.map((o) => (
                          <SelectItem key={o.value} value={o.value}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  {GOAL_CATEGORY_OPTIONS.find((x) => x.value === form.category)?.hint}
                </p>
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

      <Panel title="Sobre as categorias" description="Referência rápida">
        <ul className="text-xs text-muted-foreground grid sm:grid-cols-2 gap-2">
          {GOAL_CATEGORY_OPTIONS.map((o) => (
            <li key={o.value}>
              <span className="text-foreground font-medium">{o.label}</span> — {o.hint}
            </li>
          ))}
        </ul>
      </Panel>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {goals.map((g, idx) => {
          const pct = Math.min(100, (g.currentAmount / g.targetAmount) * 100);
          const remaining = Math.max(0, g.targetAmount - g.currentAmount);
          const onTrack = pct > 50;
          return (
            <motion.div
              key={g.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="glass rounded-xl p-5"
              style={{ boxShadow: "var(--shadow-elevated)" }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="size-10 rounded-lg grid place-items-center"
                    style={{ background: "var(--gradient-primary)" }}
                  >
                    <Target className="size-5 text-primary-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold">{g.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {categoryLabel(g.category)} · até {fmtDate(g.deadline)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => del(g.id)}
                  className="opacity-50 hover:opacity-100 hover:text-destructive"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>

              <div className="mt-5 flex items-end justify-between">
                <div>
                  <div className="text-2xl font-semibold tabular-nums">
                    {fmtCurrency(g.currentAmount)}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    de {fmtCurrency(g.targetAmount)}
                  </div>
                </div>
                <div
                  className={`text-xs px-2 py-1 rounded-md ${onTrack ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}
                >
                  {pct.toFixed(0)}% concluído
                </div>
              </div>

              <div className="mt-3 h-2 rounded-full bg-white/5 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, delay: 0.1 }}
                  className="h-full rounded-full"
                  style={{ background: "var(--gradient-primary)" }}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    update(g.id, {
                      currentAmount: Math.min(
                        g.targetAmount,
                        g.currentAmount + g.targetAmount * 0.05,
                      ),
                    })
                  }
                  className="text-xs py-2 rounded-md bg-white/[0.04] border border-border hover:bg-white/[0.08] transition"
                >
                  + 5% de aporte simulado
                </button>
                <div className="text-xs py-2 rounded-md bg-white/[0.02] border border-border text-center text-muted-foreground tabular-nums">
                  Faltam {fmtCurrency(remaining)}
                </div>
              </div>
            </motion.div>
          );
        })}
        {goals.length === 0 && (
          <Panel title="Nenhuma meta ainda">
            <p className="text-sm text-muted-foreground">
              Crie sua primeira meta para acompanhar o progresso.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}
