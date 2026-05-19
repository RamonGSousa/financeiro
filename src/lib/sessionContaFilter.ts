import { useSyncExternalStore } from "react";

const KEY = "financeHub.contaFilter";
const EVT = "financeHub-conta-filter";

export type ContaFilterValue = "all" | (string & {});

export function getSessionContaFilter(): ContaFilterValue {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") return "all";
  const v = sessionStorage.getItem(KEY);
  return v && v.length > 0 ? (v as ContaFilterValue) : "all";
}

export function setSessionContaFilter(id: ContaFilterValue) {
  if (typeof window === "undefined" || typeof sessionStorage === "undefined") return;
  if (id === "all") sessionStorage.removeItem(KEY);
  else sessionStorage.setItem(KEY, id);
  window.dispatchEvent(new Event(EVT));
}

export function subscribeSessionContaFilter(onStore: () => void) {
  if (typeof window === "undefined") return () => {};
  const fn = () => onStore();
  window.addEventListener(EVT, fn);
  return () => window.removeEventListener(EVT, fn);
}

export function useSessionContaFilter(): ContaFilterValue {
  return useSyncExternalStore(
    subscribeSessionContaFilter,
    getSessionContaFilter,
    () => "all" as ContaFilterValue,
  );
}

export function filterTransactionsByConta<T extends { contaId: string }>(
  items: T[],
  filterId: ContaFilterValue,
): T[] {
  if (filterId === "all") return items;
  return items.filter((t) => t.contaId === filterId);
}
