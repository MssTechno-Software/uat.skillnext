// Reusable hook for rendering API text in the selected language.
//
// API data is kept as received (the source text); components render it with
// tx(text), which reads the shared dynamic-translation cache through
// translateValue(). The hook re-renders when the language changes and when
// the translation service finishes filling the cache, so content already on
// screen (open drawers, chat history) switches language without a refetch.

import { useCallback, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";

import { translateValue } from "./index";

let version = 0;
const listeners = new Set();

if (typeof window !== "undefined") {
  window.addEventListener("skillnext-dynamic-translations-updated", () => {
    version += 1;
    listeners.forEach((listener) => listener());
  });
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * Returns { tx, language, version }. tx(value) gives API text in the active
 * language (non-strings are returned unchanged). language and version change
 * whenever the displayed text may change, so they can be used as memo keys.
 */
export function useApiText() {
  const { i18n } = useTranslation("ui");
  const language = String(i18n.resolvedLanguage || i18n.language || "en").split("-")[0];
  const cacheVersion = useSyncExternalStore(subscribe, () => version, () => 0);

  // language and cacheVersion are deliberate dependencies: the same text gives
  // a different result after either changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tx = useCallback((value) => (typeof value === "string" && value ? translateValue(value, { lng: language }) : value), [language, cacheVersion]);

  return { tx, language, version: cacheVersion };
}
