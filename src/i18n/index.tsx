import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import en from "./locales/en_us.json";
import { languages, STORAGE_KEY, type Lang } from "./language";

export { languages, type Lang };
export type Messages = typeof en;

/** Converts an internal language key such as "zh_cn" to a BCP-47 tag such as "zh-CN". */
export function languageTag(lang: Lang): string {
  const [language, region] = lang.split("_");
  return `${language}-${region.toUpperCase()}`;
}

/**
 * Returns the short uppercase code the language switcher shows: the bare
 * language when it has a single variant, the full tag when several regions
 * share it ("ZH-CN", "ZH-HK", "ZH-TW").
 */
export function languageCode(lang: Lang): string {
  const language = lang.split("_")[0];
  const variants = (Object.keys(languages) as Lang[]).filter((code) => code.split("_")[0] === language);
  return (variants.length > 1 ? languageTag(lang) : language).toUpperCase();
}

export interface Locale {
  lang: Lang;
  t: Messages;
}

interface I18nValue extends Locale {
  setLang: (lang: Lang) => void;
}

const english: Locale = { lang: "en_us", t: en };

const loaders = import.meta.glob<unknown>(["./locales/*.json", "!./locales/en_us.json"], { import: "default" });

const I18nContext = createContext<I18nValue>({ ...english, setLang: () => {} });

function merge(base: unknown, override: unknown): unknown {
  if (override === undefined || override === null) return base;
  if (Array.isArray(base)) {
    const items = Array.isArray(override) ? override : [];
    return base.map((item, index) => merge(item, items[index]));
  }
  if (typeof base === "object" && base !== null) {
    const source = typeof override === "object" ? (override as Record<string, unknown>) : {};
    return Object.fromEntries(
      Object.entries(base).map(([key, value]) => [key, merge(value, source[key])]),
    );
  }
  return typeof override === typeof base ? override : base;
}

export async function loadLocale(lang: Lang): Promise<Locale> {
  if (lang === "en_us") return english;
  let timeout: number | undefined;
  try {
    // A stalled catalog request must not keep the prerendered page hidden indefinitely.
    const messages = await Promise.race([
      loaders[`./locales/${lang}.json`](),
      new Promise<undefined>((resolve) => {
        timeout = window.setTimeout(resolve, 10_000);
      }),
    ]);
    if (!messages) return english;
    return { lang, t: merge(en, messages) as Messages };
  } catch {
    return english;
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Provides the active language and its matching messages together. */
export function I18nProvider({ children, initialLocale = english }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocale] = useState(initialLocale);
  const latestRequestId = useRef(0);

  useLayoutEffect(() => {
    document.documentElement.lang = languageTag(locale.lang);
    document.documentElement.style.visibility = "";
  }, [locale.lang]);

  const value = useMemo<I18nValue>(
    () => ({
      ...locale,
      setLang: async (next) => {
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {}
        // Reselecting the same language must also supersede its earlier timeout.
        const requestId = ++latestRequestId.current;
        const loaded = await loadLocale(next);
        if (requestId === latestRequestId.current) setLocale(loaded);
      },
    }),
    [locale],
  );

  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
