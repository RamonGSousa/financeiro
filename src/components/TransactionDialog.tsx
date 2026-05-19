import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useFinance } from "@/lib/store";
import type { Area, CardRef, CreditInstallmentPlan, TxStatus, TxType } from "@/lib/types";
import { categoriesFor } from "@/lib/seed";
import { TRANSFER_CATEGORY_LABEL } from "@/lib/bankAccounts";
import { parseMoneyStringPtBR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

function initialFormState(defaultArea: Area) {
  return {
    title: "",
    description: "",
    amount: "",
    type: null as TxType | null,
    category: "",
    area: defaultArea,
    paymentMethod: "Banco",
    cardType: "none" as CardRef,
    status: "paid" as TxStatus,
    recurring: false,
    client: "",
    date: new Date().toISOString().slice(0, 10),
    installmentPurchase: false,
    purchaseName: "",
    totalPurchaseAmount: "",
    totalParcels: "12",
    startingParcel: "1",
    firstParcelDate: new Date().toISOString().slice(0, 10),
    installmentCard: "none" as CardRef,
    contaId: defaultArea === "personal" ? "pf-corrente" : "pj-corrente",
    transferFrom: "pj-corrente",
    transferTo: "pf-corrente",
  };
}

export function TransactionDialog({ defaultArea = "personal" }: { defaultArea?: Area }) {
  const [open, setOpen] = useState(false);
  const addTransaction = useFinance((s) => s.addTransaction);
  const addInternalTransfer = useFinance((s) => s.addInternalTransfer);
  const clients = useFinance((s) => s.clients);
  const creditCards = useFinance((s) => s.creditCards);
  const bankAccounts = useFinance((s) => s.bankAccounts);
  const companyLabel = useFinance((s) => s.appSettings?.companyTabName || "Empresa");

  const [form, setForm] = useState(() => initialFormState(defaultArea));

  const parsedAmount = useMemo(() => parseMoneyStringPtBR(form.amount), [form.amount]);
  const parsedTotalPurchase = useMemo(
    () => parseMoneyStringPtBR(form.totalPurchaseAmount),
    [form.totalPurchaseAmount],
  );

  const inst = form.installmentPurchase && form.type === "expense";
  const isTransfer = !inst && form.category === TRANSFER_CATEGORY_LABEL;

  const cats = useMemo(() => {
    if (isTransfer) return [TRANSFER_CATEGORY_LABEL];
    if (!form.type) return [];
    return categoriesFor(form.area, form.type);
  }, [form.area, form.type, isTransfer]);

  const canSaveTransfer =
    isTransfer &&
    form.title.trim().length > 0 &&
    Boolean(form.date) &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    form.transferFrom !== form.transferTo;

  const canSaveNormal =
    form.type !== null &&
    form.title.trim().length > 0 &&
    Boolean(form.date) &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0;

  const canSaveInstallment =
    form.type === "expense" &&
    form.purchaseName.trim().length > 0 &&
    Number.isFinite(parsedTotalPurchase) &&
    parsedTotalPurchase > 0 &&
    Number.isFinite(parseInt(form.totalParcels, 10)) &&
    parseInt(form.totalParcels, 10) >= 2 &&
    Number.isFinite(parseInt(form.startingParcel, 10)) &&
    parseInt(form.startingParcel, 10) >= 1 &&
    parseInt(form.startingParcel, 10) <= parseInt(form.totalParcels, 10) &&
    Boolean(form.firstParcelDate);

  const canSave = inst ? canSaveInstallment : isTransfer ? canSaveTransfer : canSaveNormal;

  const resetForm = () => {
    setForm(initialFormState(defaultArea));
  };

  const submit = () => {
    if (isTransfer) {
      const value = roundMoney(parsedAmount);
      if (!form.title.trim() || !Number.isFinite(value) || value <= 0) {
        toast.error("Descrição e valor válido são obrigatórios");
        return;
      }
      if (form.transferFrom === form.transferTo) {
        toast.error("Selecione contas diferentes para origem e destino");
        return;
      }
      addInternalTransfer({
        fromContaId: form.transferFrom,
        toContaId: form.transferTo,
        amount: value,
        dateIso: new Date(form.date).toISOString(),
        title: form.title.trim(),
      });
      toast.success("Transferência registrada nas duas contas");
      setOpen(false);
      resetForm();
      return;
    }

    if (form.installmentPurchase && form.type === "expense") {
      const name = form.purchaseName.trim();
      const total = parsedTotalPurchase;
      const totalP = parseInt(form.totalParcels, 10);
      const startP = parseInt(form.startingParcel, 10);
      if (!name || !Number.isFinite(total) || total <= 0) {
        toast.error("Nome da compra e valor total são obrigatórios");
        return;
      }
      if (!Number.isFinite(totalP) || totalP < 2) {
        toast.error("Informe pelo menos 2 parcelas");
        return;
      }
      if (!Number.isFinite(startP) || startP < 1 || startP > totalP) {
        toast.error(`Parcela inicial deve estar entre 1 e ${totalP}`);
        return;
      }
      const parcel = roundMoney(total / totalP);
      const plan: CreditInstallmentPlan = {
        totalPurchaseAmount: total,
        totalParcels: totalP,
        nextParcelNumber: startP,
        firstParcelDueDate: new Date(form.firstParcelDate).toISOString(),
        cardRef: form.installmentCard === "none" ? undefined : form.installmentCard,
        settled: false,
      };
      addTransaction({
        title: name,
        description: form.description || `Compra parcelada (${totalP}x)`,
        amount: parcel,
        type: "expense",
        category:
          form.category && cats.includes(form.category) ? form.category : (cats[0] ?? "Outros"),
        area: form.area,
        paymentMethod: "Cartão de Crédito",
        cardType: form.installmentCard === "none" ? "none" : form.installmentCard,
        status: "paid",
        recurring: true,
        client: form.client || undefined,
        date: new Date(form.firstParcelDate).toISOString(),
        installment: { current: startP, total: totalP },
        creditInstallment: plan,
        contaId: form.contaId,
      });
      toast.success("Compra parcelada registrada");
      setOpen(false);
      resetForm();
      return;
    }

    if (!form.type) {
      toast.error("Selecione o tipo: Entrada ou Saída");
      return;
    }
    if (!form.title.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Descrição e valor válido (maior que zero) são obrigatórios");
      return;
    }
    const value = roundMoney(parsedAmount);
    addTransaction({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      amount: value,
      type: form.type,
      category:
        form.category && cats.includes(form.category) ? form.category : (cats[0] ?? "Outros"),
      area: form.area,
      paymentMethod: form.paymentMethod,
      cardType: form.cardType,
      status: form.status,
      recurring: form.recurring,
      client: form.client || undefined,
      date: new Date(form.date).toISOString(),
      contaId: form.contaId,
    });
    toast.success("Transação adicionada");
    setOpen(false);
    resetForm();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setForm(initialFormState(defaultArea));
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" className="gap-2">
          <Plus className="size-4" />
          Nova Transação
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova Transação</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {!inst ? (
            <>
              <div className="col-span-2">
                <Label className="text-xs">Descrição</Label>
                <Input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Ex.: PIX recebido, supermercado…"
                  autoComplete="off"
                />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Tipo (obrigatório)</Label>
                {!isTransfer ? (
                  <div className="mt-1 flex rounded-md border border-input p-0.5 bg-muted/30">
                    <button
                      type="button"
                      aria-pressed={form.type === "income"}
                      aria-label="Tipo: entrada (receita)"
                      className={cn(
                        "flex-1 rounded-sm py-2 text-sm font-medium transition-colors",
                        form.type === "income"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      onClick={() =>
                        setForm({
                          ...form,
                          type: "income",
                          category: "",
                          installmentPurchase: false,
                        })
                      }
                    >
                      Entrada
                    </button>
                    <button
                      type="button"
                      aria-pressed={form.type === "expense"}
                      aria-label="Tipo: saída (despesa)"
                      className={cn(
                        "flex-1 rounded-sm py-2 text-sm font-medium transition-colors",
                        form.type === "expense"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                      onClick={() => setForm({ ...form, type: "expense", category: "" })}
                    >
                      Saída
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 grid sm:grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs">Conta de origem</Label>
                      <Select
                        value={form.transferFrom}
                        onValueChange={(v) => setForm({ ...form, transferFrom: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {bankAccounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs">Conta de destino</Label>
                      <Select
                        value={form.transferTo}
                        onValueChange={(v) => setForm({ ...form, transferTo: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {bankAccounts.map((a) => (
                            <SelectItem key={a.id} value={a.id}>
                              {a.nome}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}
              </div>
              <div>
                <Label className="text-xs">Valor (R$)</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="0,00 ou 1.250,75"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label className="text-xs">Data</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              {!isTransfer && (
                <div className="col-span-2">
                  <Label className="text-xs">Conta do lançamento</Label>
                  <Select
                    value={form.contaId}
                    onValueChange={(v) => setForm({ ...form, contaId: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="col-span-2 rounded-lg border border-border px-3 py-2 bg-white/[0.02]">
                <Label className="text-xs text-muted-foreground">Modo</Label>
                <div className="text-sm font-medium">Compra parcelada no cartão</div>
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Nome da compra</Label>
                <Input
                  value={form.purchaseName}
                  onChange={(e) => setForm({ ...form, purchaseName: e.target.value })}
                  placeholder="Ex.: Notebook, Geladeira…"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label className="text-xs">Valor total (R$)</Label>
                <Input
                  type="text"
                  inputMode="decimal"
                  value={form.totalPurchaseAmount}
                  onChange={(e) => setForm({ ...form, totalPurchaseAmount: e.target.value })}
                  placeholder="0,00"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label className="text-xs">Parcelas (total)</Label>
                <Input
                  inputMode="numeric"
                  value={form.totalParcels}
                  onChange={(e) => setForm({ ...form, totalParcels: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">Parcela inicial (próxima a pagar)</Label>
                <Input
                  inputMode="numeric"
                  value={form.startingParcel}
                  onChange={(e) => setForm({ ...form, startingParcel: e.target.value })}
                  placeholder="1"
                />
              </div>
              <div>
                <Label className="text-xs">Data da 1ª parcela</Label>
                <Input
                  type="date"
                  value={form.firstParcelDate}
                  onChange={(e) => setForm({ ...form, firstParcelDate: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Conta do lançamento</Label>
                <Select
                  value={form.contaId}
                  onValueChange={(v) => setForm({ ...form, contaId: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {bankAccounts.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label className="text-xs">Cartão / banco (opcional)</Label>
                <Select
                  value={form.installmentCard}
                  onValueChange={(v: CardRef) => setForm({ ...form, installmentCard: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum cartão cadastrado</SelectItem>
                    {creditCards.map((card) => (
                      <SelectItem key={card.id} value={card.id}>
                        {card.name} · •••• {card.lastFour}
                      </SelectItem>
                    ))}
                    <SelectItem value="personal">Legado: cartão pessoal</SelectItem>
                    <SelectItem value="evozzn">Legado: cartão empresa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          <div>
            <Label className="text-xs">Área</Label>
            <Select
              value={form.area}
              onValueChange={(v: Area) =>
                setForm({
                  ...form,
                  area: v,
                  category: "",
                  contaId: v === "personal" ? "pf-corrente" : "pj-corrente",
                })
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="personal">Pessoal</SelectItem>
                <SelectItem value="business">{companyLabel}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Categoria</Label>
            <Select
              value={
                form.category && cats.includes(form.category) ? form.category : (cats[0] ?? "")
              }
              disabled={!isTransfer && (!form.type || cats.length === 0)}
              onValueChange={(v) =>
                setForm({
                  ...form,
                  category: v,
                  type: v === TRANSFER_CATEGORY_LABEL ? null : form.type,
                  installmentPurchase:
                    v === TRANSFER_CATEGORY_LABEL ? false : form.installmentPurchase,
                })
              }
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    !form.type && !isTransfer ? "Selecione Entrada ou Saída" : "Categoria"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {cats.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!inst && !isTransfer && (
            <>
              <div>
                <Label className="text-xs">Cartão</Label>
                <Select
                  value={form.cardType}
                  onValueChange={(v: CardRef) => setForm({ ...form, cardType: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Nenhum cartão</SelectItem>
                    {creditCards.map((card) => (
                      <SelectItem key={card.id} value={card.id}>
                        {card.name} · •••• {card.lastFour}
                      </SelectItem>
                    ))}
                    <SelectItem value="personal">Antigo: cartão pessoal (legado)</SelectItem>
                    <SelectItem value="evozzn">Antigo: cartão empresa (legado)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v: TxStatus) => setForm({ ...form, status: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="paid">Pago</SelectItem>
                    <SelectItem value="pending">Pendente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}

          {form.area === "business" && (
            <div className="col-span-2">
              <Label className="text-xs">Cliente (opcional)</Label>
              <Select
                value={form.client || "none"}
                onValueChange={(v) => setForm({ ...form, client: v === "none" ? "" : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Nenhum" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="col-span-2">
            <Label className="text-xs">Observações (opcional)</Label>
            <Textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              rows={2}
            />
          </div>

          {!inst && (
            <div className="col-span-2 flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <Label className="text-sm">Recorrente</Label>
              <Switch
                checked={form.recurring}
                onCheckedChange={(v) => setForm({ ...form, recurring: v })}
              />
            </div>
          )}

          {form.type === "expense" && (
            <div className="col-span-2 flex items-center justify-between rounded-lg border border-primary/25 bg-primary/5 px-3 py-2">
              <div>
                <Label className="text-sm">Compra parcelada no cartão</Label>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Controle de parcelas, valor da parcela e quitado automático
                </p>
              </div>
              <Switch
                checked={form.installmentPurchase}
                onCheckedChange={(v) =>
                  setForm({ ...form, installmentPurchase: v, recurring: v ? true : form.recurring })
                }
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={!canSave}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
