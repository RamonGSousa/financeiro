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
} from "../types";

export type PersistedAppData = {
  appSettings: AppSettings;
  onboarded: boolean;
  transactions: Transaction[];
  investments: Investment[];
  goals: Goal[];
  clients: Client[];
  creditCards: CreditCard[];
  bankAccounts?: BankAccount[];
  businessContracts?: BusinessContractRecord[];
  purchaseInstallments?: PurchaseInstallmentRecord[];
};

export type DesktopStorageInfo = {
  userData: string;
  financeHubDir: string;
  appDataFile: string;
  startedMarker: string;
};

/** Expõe IPC do preload no browser (contextBridge). */
type FinanceDesktopApi = {
  loadAppData: () => Promise<unknown>;
  saveAppData: (data: unknown) => Promise<unknown>;
  resetAppData: () => Promise<unknown>;
  getStorageInfo: () => Promise<DesktopStorageInfo>;
};

declare global {
  interface Window {
    financeDesktop?: FinanceDesktopApi;
  }
}

function getDesktopApi(): FinanceDesktopApi | null {
  if (typeof window === "undefined") return null;
  // fix: evitar `any` no window — tipagem explícita para ESLint e IPC do preload
  return window.financeDesktop ?? null;
}

export async function getStorageInfo(): Promise<DesktopStorageInfo | null> {
  const api = getDesktopApi();
  if (!api || typeof api.getStorageInfo !== "function") return null;
  return (await api.getStorageInfo()) as DesktopStorageInfo;
}

export async function loadAppData(): Promise<PersistedAppData | null> {
  const api = getDesktopApi();
  if (!api) {
    console.error(
      "financeDesktop não está disponível. O preload/IPC do Electron provavelmente não foi carregado.",
    );
    return null;
  }
  const raw = await api.loadAppData();
  if (!raw || typeof raw !== "object") return null;
  // A validação completa pode ser adicionada depois; aqui garantimos pelo menos que o formato exista.
  return raw as PersistedAppData;
}

export async function saveAppData(data: PersistedAppData): Promise<void> {
  const api = getDesktopApi();
  if (!api) {
    // Falhar cedo evita "parecer que salvou" mas não persistir em desktop.
    throw new Error(
      "financeDesktop não está disponível. O preload/IPC do Electron provavelmente não foi carregado.",
    );
  }
  const res = await api.saveAppData(data);
  // fix: resultado do IPC tipado sem `any` (erro estruturado do main)
  if (res && typeof res === "object" && "ok" in res && (res as { ok?: boolean }).ok === false) {
    const err =
      "error" in res && typeof (res as { error?: unknown }).error === "string"
        ? (res as { error: string }).error
        : "Falha ao salvar dados";
    throw new Error(err);
  }
}

export async function resetAppData(): Promise<void> {
  const api = getDesktopApi();
  if (!api) {
    throw new Error(
      "financeDesktop não está disponível. O preload/IPC do Electron provavelmente não foi carregado.",
    );
  }
  await api.resetAppData();
}
