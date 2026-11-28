"use client";

import { useState, createContext, useContext } from "react";
import en from "../lib/i18n/en.json";
import hi from "../lib/i18n/hi.json";

type Language = "en" | "hi";

interface I18nContextType {
  lang: Language;
  setLang: (l: Language) => void;
  t: (key: keyof typeof en) => string;
}

const dictionaries = { en, hi };

export const I18nContext = createContext<I18nContextType>({
  lang: "en",
  setLang: () => {},
  t: (key) => en[key] || String(key),
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Language>("en");

  const t = (key: keyof typeof en): string => {
    const dict = dictionaries[lang] || en;
    return dict[key] || en[key] || String(key);
  };

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
