import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  getInitialLanguage,
  persistLanguage,
  translate,
  translateError,
  type Language,
} from "./i18n-core";

type I18nContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  toggleLanguage: () => void;
  t: (key: string, values?: Record<string, string | number>) => string;
  error: (code: string | null | undefined) => string;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() =>
    getInitialLanguage(
      typeof window === "undefined" ? undefined : window.localStorage,
      typeof navigator === "undefined" ? [] : [...navigator.languages, navigator.language],
    ),
  );

  const setLanguage = (nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    if (typeof window !== "undefined") persistLanguage(window.localStorage, nextLanguage);
  };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage: () => setLanguage(language === "en" ? "fr" : "en"),
      t: (key, values) => translate(language, key, values),
      error: (code) => translateError(language, code),
    }),
    [language],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
