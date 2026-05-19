import { create } from "zustand";
import type {
  AppSettings,
  BankAccount,
  BusinessContractRecord,
  Client,
  CreditCard,
  Goal,
  Investment,
  PurchaseInstallmentRecord,
  Transaction,
} from "./types";
import { DEFAULT_APP_SETTINGS } from "./types";
import {
  mergeBankAccounts,
  MIGRATION_DEFAULT_CONTA_ID,
  TRANSFER_CATEGORY_LABEL,
} from "./bankAccounts";
import {
  applyInitialSetupDoneFlags,
  hasPersistedFinanceData,
  settingsLookCustomized,
} from "./initial-setup";
import { seedClients, seedGoals, seedInvestments, seedTransactions } from "./seed";
import { uid } from "./format";
import { addMonthsIso } from "./extratoImportUtils";
import type { PersistedAppData } from "./persistence/desktopAppDataStorage";
import {
  resetAppData as resetAppDataOnDisk,
  saveAppData,
} from "./persistence/desktopAppDataStorage";
import { toast } from "sonner";

type PersistedSnapshot = PersistedAppData;

interface FinanceState {
  // Dados persistidos
  transactions: Transaction[];
  investments: Investment[];
  goals: Goal[];
  clients: Client[];
  creditCards: CreditCard[];
  bankAccounts: BankAccount[];
  businessContracts: BusinessContractRecord[];
  purchaseInstallments: PurchaseInstallmentRecord[];
  appSettings: AppSettings;
  onboarded: boolean;

  // Dados transitórios (não persistir)
  persistHydrated: boolean;
  setupWizardOpen: boolean;

  hydrateFromStorage: (data: PersistedSnapshot | null) => void;

  addTransaction: (
    t: Omit<Transaction, "id" | "createdAt" | "contaId"> & { contaId?: string },
  ) => void;
  addTransactions: (
    items: (Omit<Transaction, "id" | "createdAt" | "contaId"> & { contaId?: string })[],
  ) => Transaction[];
  updateTransaction: (id: string, t: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;

  addInternalTransfer: (p: {
    fromContaId: string;
    toContaId: string;
    amount: number;
    dateIso: string;
    title?: string;
  }) => void;

  addBankAccount: (a: Omit<BankAccount, "id" | "custom">) => string;
  updateBankAccount: (id: string, p: Partial<Pick<BankAccount, "nome">>) => void;

  addInvestment: (i: Omit<Investment, "id" | "createdAt">) => void;
  updateInvestment: (id: string, i: Partial<Investment>) => void;
  deleteInvestment: (id: string) => void;

  addGoal: (g: Omit<Goal, "id" | "createdAt">) => void;
  updateGoal: (id: string, g: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;

  addClient: (c: Omit<Client, "id" | "createdAt">) => void;
  updateClient: (id: string, c: Partial<Client>) => void;
  deleteClient: (id: string) => void;

  addBusinessContract: (
    c: Omit<BusinessContractRecord, "id" | "createdAt">,
  ) => BusinessContractRecord;
  updateBusinessContract: (id: string, c: Partial<BusinessContractRecord>) => void;

  addPurchaseInstallment: (
    p: Omit<PurchaseInstallmentRecord, "id" | "createdAt">,
  ) => PurchaseInstallmentRecord;
  updatePurchaseInstallment: (id: string, p: Partial<PurchaseInstallmentRecord>) => void;
  /** Marca a parcela `parcelaAtual` como paga e avança o plano. */
  payNextPurchaseInstallmentParcel: (planId: string) => void;
  /** Vincula transação a um parcelamento e registra parcela paga (importação / reconhecimento). */
  linkPurchaseInstallmentPayment: (planId: string, txId: string, parcelNumber: number) => void;

  addCreditCard: (c: Omit<CreditCard, "id" | "createdAt">) => string;
  updateCreditCard: (id: string, c: Partial<CreditCard>) => void;
  deleteCreditCard: (id: string) => void;

  updateAppSettings: (p: Partial<AppSettings>) => void;

  // Abrir/reabrir o wizard sem alterar o indicador persistente de conclusão
  reopenSetupWizard: () => void;
  closeSetupWizard: () => void;

  // Finalizar e marcar conclusão (persistido)
  completeSetupWizard: () => void;

  // Demonstração / resets
  resetSeed: () => void;
  clearAll: () => void;
  resetOnboarding: () => void;
  resetApplication: () => void;
}

const emptyCore = {
  clients: [] as Client[],
  transactions: [] as Transaction[],
  investments: [] as Investment[],
  goals: [] as Goal[],
  creditCards: [] as CreditCard[],
  bankAccounts: mergeBankAccounts(null),
  businessContracts: [] as BusinessContractRecord[],
  purchaseInstallments: [] as PurchaseInstallmentRecord[],
};

const initData = () => {
  const clients = seedClients();
  return {
    clients,
    transactions: seedTransactions(clients),
    investments: seedInvestments(),
    goals: seedGoals(),
  };
};

const buildPersistedSnapshot = (s: FinanceState): PersistedSnapshot => ({
  appSettings: s.appSettings,
  onboarded: s.onboarded,
  transactions: s.transactions,
  investments: s.investments,
  goals: s.goals,
  clients: s.clients,
  creditCards: s.creditCards,
  bankAccounts: s.bankAccounts,
  businessContracts: s.businessContracts,
  purchaseInstallments: s.purchaseInstallments,
});

// Evita escrita por ação repetida durante o wizard (burst de updates sincronos).
let persistScheduled = false;
let lastPersistErrorToast = 0;
function schedulePersist(get: () => FinanceState) {
  if (persistScheduled) return;
  persistScheduled = true;
  queueMicrotask(() => {
    persistScheduled = false;
    const st = get();
    if (!st.persistHydrated) return;
    void saveAppData(buildPersistedSnapshot(st)).catch((e) => {
      console.error("[persist] falhou:", e);
      const now = Date.now();
      if (now - lastPersistErrorToast > 8000) {
        lastPersistErrorToast = now;
        toast.error("Não foi possível salvar os dados no disco.", {
          description: String((e as Error)?.message ?? e),
        });
      }
    });
  });
}

function deriveSetupCompletion(loaded: PersistedSnapshot, current: AppSettings): AppSettings {
  const heuristicSnapshot = {
    appSettings: current,
    onboarded: loaded.onboarded,
    transactions: { length: loaded.transactions.length },
    clients: { length: loaded.clients.length },
    creditCards: { length: loaded.creditCards.length },
    goals: { length: loaded.goals.length },
    investments: { length: loaded.investments.length },
  };

  const initialSetupDone =
    current.initialSetupDone === true ||
    current.setupWizardComplete === true ||
    loaded.onboarded === true ||
    hasPersistedFinanceData(heuristicSnapshot) ||
    settingsLookCustomized(heuristicSnapshot);

  if (!initialSetupDone) return { ...current, setupWizardComplete: false, initialSetupDone: false };
  return applyInitialSetupDoneFlags(current);
}

export const useFinance = create<FinanceState>()((set, get) => ({
  ...emptyCore,
  appSettings: { ...DEFAULT_APP_SETTINGS },
  onboarded: false,
  persistHydrated: false,
  setupWizardOpen: false,

  hydrateFromStorage: (data) => {
    if (!data) {
      set(() => ({
        ...emptyCore,
        appSettings: { ...DEFAULT_APP_SETTINGS },
        onboarded: false,
        persistHydrated: true,
        setupWizardOpen: true,
      }));
      return;
    }

    const appSettingsLoaded: AppSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...(data.appSettings ?? {}),
    };

    const appSettingsDerived = deriveSetupCompletion(data, appSettingsLoaded);

    set(() => ({
      transactions: (Array.isArray(data.transactions) ? data.transactions : []).map((t) => ({
        ...t,
        contaId:
          t.contaId && String(t.contaId).trim().length > 0 ? t.contaId : MIGRATION_DEFAULT_CONTA_ID,
      })),
      investments: Array.isArray(data.investments) ? data.investments : [],
      goals: Array.isArray(data.goals) ? data.goals : [],
      clients: Array.isArray(data.clients) ? data.clients : [],
      creditCards: Array.isArray(data.creditCards) ? data.creditCards : [],
      bankAccounts: mergeBankAccounts(data.bankAccounts),
      businessContracts: Array.isArray(data.businessContracts) ? data.businessContracts : [],
      purchaseInstallments: Array.isArray(data.purchaseInstallments)
        ? data.purchaseInstallments
        : [],
      appSettings: appSettingsDerived,
      onboarded: data.onboarded === true || appSettingsDerived.initialSetupDone === true,
      persistHydrated: true,
      setupWizardOpen: appSettingsDerived.initialSetupDone !== true,
    }));
  },

  addTransaction: (t) =>
    set((s) => {
      const contaId =
        t.contaId && String(t.contaId).trim().length > 0
          ? t.contaId
          : t.area === "personal"
            ? "pf-corrente"
            : "pj-corrente";
      const row: Transaction = {
        ...(t as Omit<Transaction, "id" | "createdAt">),
        contaId,
        id: uid(),
        createdAt: new Date().toISOString(),
      };
      return { transactions: [row, ...s.transactions] };
    }),

  addTransactions: (items) => {
    if (!items.length) return [];
    const now = new Date().toISOString();
    const batch = items.map((t) => {
      const contaId =
        t.contaId && String(t.contaId).trim().length > 0
          ? t.contaId
          : t.area === "personal"
            ? "pf-corrente"
            : "pj-corrente";
      return {
        ...(t as Omit<Transaction, "id" | "createdAt">),
        contaId,
        id: uid(),
        createdAt: now,
      } as Transaction;
    });
    set((s) => ({ transactions: [...batch, ...s.transactions] }));
    return batch;
  },

  updateTransaction: (id, t) =>
    set((s) => ({
      transactions: s.transactions.map((x) => (x.id === id ? { ...x, ...t } : x)),
    })),

  deleteTransaction: (id) =>
    set((s) => {
      const target = s.transactions.find((x) => x.id === id);
      const ids = new Set<string>([id]);
      if (target?.transferenciaParId) {
        for (const x of s.transactions) {
          if (x.transferenciaParId === target.transferenciaParId) ids.add(x.id);
        }
      }
      return { transactions: s.transactions.filter((x) => !ids.has(x.id)) };
    }),

  addInternalTransfer: ({ fromContaId, toContaId, amount, dateIso, title }) => {
    const accFrom = get().bankAccounts.find((a) => a.id === fromContaId);
    const accTo = get().bankAccounts.find((a) => a.id === toContaId);
    const v = Math.round(amount * 100) / 100;
    if (!accFrom || !accTo || fromContaId === toContaId || !Number.isFinite(v) || v <= 0) return;
    const pairId = uid();
    const now = new Date().toISOString();
    const cat = TRANSFER_CATEGORY_LABEL;
    const label = title?.trim() || "Transferência entre contas";
    const expenseArea = accFrom.perfil === "pj" ? ("business" as const) : ("personal" as const);
    const incomeArea = accTo.perfil === "pj" ? ("business" as const) : ("personal" as const);
    const tExpense: Transaction = {
      id: uid(),
      createdAt: now,
      title: label,
      description: `Para ${accTo.nome}`,
      amount: v,
      type: "expense",
      category: cat,
      area: expenseArea,
      paymentMethod: "Transferência interna",
      cardType: "none",
      status: "paid",
      recurring: false,
      date: dateIso,
      contaId: fromContaId,
      transferenciaParId: pairId,
      counterpartyContaId: toContaId,
    };
    const tIncome: Transaction = {
      id: uid(),
      createdAt: now,
      title: label,
      description: `De ${accFrom.nome}`,
      amount: v,
      type: "income",
      category: cat,
      area: incomeArea,
      paymentMethod: "Transferência interna",
      cardType: "none",
      status: "paid",
      recurring: false,
      date: dateIso,
      contaId: toContaId,
      transferenciaParId: pairId,
      counterpartyContaId: fromContaId,
    };
    set((s) => ({ transactions: [tIncome, tExpense, ...s.transactions] }));
  },

  addBankAccount: (a) => {
    const id = uid();
    const row: BankAccount = { ...a, id, custom: true };
    set((s) => ({ bankAccounts: [...s.bankAccounts, row] }));
    return id;
  },

  updateBankAccount: (id, p) =>
    set((s) => ({
      bankAccounts: s.bankAccounts.map((x) => (x.id === id ? { ...x, ...p } : x)),
    })),

  addInvestment: (i) =>
    set((s) => ({
      investments: [{ ...i, id: uid(), createdAt: new Date().toISOString() }, ...s.investments],
    })),

  updateInvestment: (id, i) =>
    set((s) => ({
      investments: s.investments.map((x) => (x.id === id ? { ...x, ...i } : x)),
    })),

  deleteInvestment: (id) => set((s) => ({ investments: s.investments.filter((x) => x.id !== id) })),

  addGoal: (g) =>
    set((s) => ({
      goals: [{ ...g, id: uid(), createdAt: new Date().toISOString() }, ...s.goals],
    })),

  updateGoal: (id, g) =>
    set((s) => ({ goals: s.goals.map((x) => (x.id === id ? { ...x, ...g } : x)) })),

  deleteGoal: (id) => set((s) => ({ goals: s.goals.filter((x) => x.id !== id) })),

  addClient: (c) =>
    set((s) => ({
      clients: [{ ...c, id: uid(), createdAt: new Date().toISOString() }, ...s.clients],
    })),

  updateClient: (id, c) =>
    set((s) => ({ clients: s.clients.map((x) => (x.id === id ? { ...x, ...c } : x)) })),

  deleteClient: (id) => set((s) => ({ clients: s.clients.filter((x) => x.id !== id) })),

  addBusinessContract: (c) => {
    const row: BusinessContractRecord = { ...c, id: uid(), createdAt: new Date().toISOString() };
    set((s) => ({ businessContracts: [row, ...s.businessContracts] }));
    return row;
  },

  updateBusinessContract: (id, c) =>
    set((s) => ({
      businessContracts: s.businessContracts.map((x) => (x.id === id ? { ...x, ...c } : x)),
    })),

  addPurchaseInstallment: (p) => {
    const row: PurchaseInstallmentRecord = { ...p, id: uid(), createdAt: new Date().toISOString() };
    set((s) => ({ purchaseInstallments: [row, ...s.purchaseInstallments] }));
    return row;
  },

  updatePurchaseInstallment: (id, p) =>
    set((s) => ({
      purchaseInstallments: s.purchaseInstallments.map((x) => (x.id === id ? { ...x, ...p } : x)),
    })),

  payNextPurchaseInstallmentParcel: (planId) =>
    set((s) => ({
      purchaseInstallments: s.purchaseInstallments.map((pl) => {
        if (pl.id !== planId) return pl;
        if (pl.status === "quitado") return pl;
        const n = pl.parcelaAtual;
        if (n > pl.totalParcelas) return pl;
        const parcelasPagas = [...new Set([...pl.parcelasPagas, n])].sort((a, b) => a - b);
        const finished = n >= pl.totalParcelas;
        const nextParcela = finished ? pl.totalParcelas + 1 : n + 1;
        const proximoVencimento = finished ? pl.proximoVencimento : addMonthsIso(pl.dataInicio, n);
        return {
          ...pl,
          parcelasPagas,
          parcelaAtual: nextParcela,
          proximoVencimento,
          status: finished ? ("quitado" as const) : ("em_andamento" as const),
        };
      }),
    })),

  linkPurchaseInstallmentPayment: (planId, txId, parcelNumber) =>
    set((s) => ({
      purchaseInstallments: s.purchaseInstallments.map((pl) => {
        if (pl.id !== planId) return pl;
        const transacoesVinculadas = [...new Set([...pl.transacoesVinculadas, txId])];
        const parcelasPagas = [...new Set([...pl.parcelasPagas, parcelNumber])].sort(
          (a, b) => a - b,
        );
        const finished = parcelNumber >= pl.totalParcelas;
        const nextParcela = finished ? pl.totalParcelas + 1 : parcelNumber + 1;
        const proximoVencimento = finished
          ? pl.proximoVencimento
          : addMonthsIso(pl.dataInicio, parcelNumber);
        return {
          ...pl,
          transacoesVinculadas,
          parcelasPagas,
          parcelaAtual: nextParcela,
          proximoVencimento,
          status: finished ? ("quitado" as const) : ("em_andamento" as const),
        };
      }),
    })),

  addCreditCard: (c) => {
    const id = uid();
    set((s) => ({
      creditCards: [{ ...c, id, createdAt: new Date().toISOString() }, ...s.creditCards],
    }));
    return id;
  },

  updateCreditCard: (id, c) =>
    set((s) => ({
      creditCards: s.creditCards.map((x) => (x.id === id ? { ...x, ...c } : x)),
    })),

  deleteCreditCard: (id) =>
    set((s) => ({
      creditCards: s.creditCards.filter((x) => x.id !== id),
      transactions: s.transactions.map((t) =>
        t.cardType === id ? { ...t, cardType: "none" as const } : t,
      ),
    })),

  updateAppSettings: (p) =>
    set((s) => {
      const next = { ...s.appSettings, ...p };
      // Proteção: uma vez concluído, não devolvemos automaticamente para false.
      if (s.appSettings.initialSetupDone === true) {
        next.initialSetupDone = true;
        next.setupWizardComplete = true;
      }
      // Se o usuário salvou nome/empresa, já consideramos perfil criado.
      if (s.appSettings.initialSetupDone !== true) {
        const looksCustomized = settingsLookCustomized({
          appSettings: next,
          onboarded: s.onboarded,
          transactions: { length: s.transactions.length },
          clients: { length: s.clients.length },
          creditCards: { length: s.creditCards.length },
          goals: { length: s.goals.length },
          investments: { length: s.investments.length },
        });
        if (looksCustomized) return { appSettings: applyInitialSetupDoneFlags(next) };
      }
      return { appSettings: next };
    }),

  reopenSetupWizard: () => set({ setupWizardOpen: true }),
  closeSetupWizard: () => set({ setupWizardOpen: false }),

  completeSetupWizard: () =>
    set((s) => ({
      appSettings: applyInitialSetupDoneFlags(s.appSettings),
      onboarded: true,
      setupWizardOpen: false,
    })),

  resetSeed: () =>
    set(() => {
      const demo = initData();
      return {
        ...demo,
        bankAccounts: mergeBankAccounts(null),
        creditCards: [],
        businessContracts: [],
        purchaseInstallments: [],
        appSettings: applyInitialSetupDoneFlags({ ...DEFAULT_APP_SETTINGS }),
        onboarded: true,
        setupWizardOpen: false,
      };
    }),

  clearAll: () =>
    set((s) => ({
      ...emptyCore,
      appSettings: { ...DEFAULT_APP_SETTINGS },
      onboarded: false,
      setupWizardOpen: true,
    })),

  resetOnboarding: () =>
    set(() => ({
      ...emptyCore,
      appSettings: { ...DEFAULT_APP_SETTINGS },
      onboarded: false,
      setupWizardOpen: true,
    })),

  resetApplication: () => {
    // Apaga arquivo e reinicia estado (persistência deve ser re-criada com estado vazio).
    void resetAppDataOnDisk()
      .catch(() => {})
      .finally(() => {
        set(() => ({
          ...emptyCore,
          appSettings: { ...DEFAULT_APP_SETTINGS },
          onboarded: false,
          persistHydrated: true,
          setupWizardOpen: true,
        }));
      });
  },
}));

// Depois de qualquer update, agendamos persistência para garantir durabilidade em desktop.
// Isso cobre: create/edit/delete (cartões, transações, investimentos, metas, clientes, configs).
useFinance.subscribe((st) => {
  // Evita persistir antes de ter carregado do disco.
  if (!st.persistHydrated) return;
  schedulePersist(() => useFinance.getState());
});

// A hidratação do arquivo acontece fora do store (no root) para permitir controle de renderização.
