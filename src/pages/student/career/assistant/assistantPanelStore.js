// Open / closed state of the AI Career Assistant drawer.
// Kept tiny and free of UI imports so the sidebar, the dashboard and the
// student layout can use it without loading the chat code.

import { useSyncExternalStore } from "react";

let open = false;
let opener = null;
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener());

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Opens the drawer and remembers the control that opened it (focus returns there on close). */
export function openCareerAssistant() {
  if (typeof document !== "undefined") opener = document.activeElement;
  if (open) return;
  open = true;
  emit();
}

export function closeCareerAssistant() {
  if (!open) return;
  open = false;
  emit();
  const target = opener;
  opener = null;
  // After the drawer has unmounted.
  setTimeout(() => {
    if (target?.isConnected && typeof target.focus === "function") target.focus();
  }, 0);
}

export function useCareerAssistantOpen() {
  return useSyncExternalStore(subscribe, () => open, () => false);
}
