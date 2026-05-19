import type { AppSettings } from "./types";
import { DEFAULT_APP_SETTINGS } from "./types";

/** Dados mínimos para inferir se o cadastro inicial já deveria estar concluído (migração / recuperação). */
export type InitialSetupSnapshot = {
  appSettings: AppSettings;
  onboarded: boolean;
  transactions: { length: number };
  clients: { length: number };
  creditCards: { length: number };
  goals: { length: number };
  investments: { length: number };
};

export function hasPersistedFinanceData(s: InitialSetupSnapshot): boolean {
  return (
    s.transactions.length > 0 ||
    s.clients.length > 0 ||
    s.creditCards.length > 0 ||
    s.goals.length > 0 ||
    s.investments.length > 0
  );
}

/** Nome do app ou da empresa alterado em relação ao padrão de primeira instalação. */
export function settingsLookCustomized(s: InitialSetupSnapshot): boolean {
  const t = (s.appSettings.appShortTitle ?? "").trim();
  const c = (s.appSettings.companyTabName ?? "").trim();
  return (
    (t !== "" && t !== DEFAULT_APP_SETTINGS.appShortTitle) ||
    (c !== "" && c !== DEFAULT_APP_SETTINGS.companyTabName)
  );
}

export function applyInitialSetupDoneFlags(settings: AppSettings): AppSettings {
  return {
    ...settings,
    setupWizardComplete: true,
    initialSetupDone: true,
  };
}
