export const languages = {
  en_us: "English",
  de_de: "Deutsch",
  es_es: "Español",
  fr_fr: "Français",
  id_id: "Bahasa Indonesia",
  ja_jp: "日本語",
  ko_kr: "한국어",
  nl_nl: "Nederlands",
  pl_pl: "Polski",
  pt_br: "Português (Brasil)",
  ru_ru: "Русский",
  tr_tr: "Türkçe",
  vi_vn: "Tiếng Việt",
  zh_cn: "简体中文",
  zh_hk: "繁體中文（香港）",
  zh_tw: "繁體中文（台灣）",
} as const;

export type Lang = keyof typeof languages;
export const STORAGE_KEY = "pumpkin_lang";

interface LanguageOptions {
  supported: Lang[];
  storageKey: string;
  catalogs: Record<string, string>;
}

/**
 * Inlined in the head so language detection runs before the prerendered HTML can paint.
 * Keep dependencies local or pass them as arguments.
 */
export function prepareLanguage({ supported, storageKey, catalogs }: LanguageOptions) {
  function resolveLang(value: string | null): Lang | undefined {
    if (!value) return;
    const code = value.toLowerCase().replaceAll("-", "_");
    const exact = supported.find((lang) => lang === code);
    if (exact) return exact;
    const [language, ...subtags] = code.split("_");
    if (language === "zh") {
      const hant = subtags.some((subtag) => subtag.startsWith("hant"));
      const hans = subtags.some((subtag) => subtag.startsWith("hans"));
      if (hant) return subtags.includes("hk") ? "zh_hk" : "zh_tw";
      if (hans) return "zh_cn";
      if (subtags.includes("hk")) return "zh_hk";
      if (subtags.some((subtag) => subtag === "tw" || subtag === "mo")) return "zh_tw";
    }
    return supported.find((lang) => lang.split("_")[0] === language);
  }

  let lang: Lang | undefined;
  try {
    const saved = localStorage.getItem(storageKey);
    lang = resolveLang(saved);
    if (lang && saved !== lang) localStorage.setItem(storageKey, lang);
  } catch {}
  if (!lang) {
    const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
    lang = preferred.map(resolveLang).find(Boolean);
  }
  if (!lang || lang === "en_us") return;

  if (catalogs[lang]) {
    const preload = document.createElement("link");
    preload.rel = "modulepreload";
    preload.href = catalogs[lang];
    document.head.append(preload);
  }

  const html = document.documentElement;
  const fallbackTitle = document.title;
  document.title = "Pumpkin";
  html.dataset.initialLang = lang;
  html.style.visibility = "hidden";

  function restoreFallback() {
    if (!html.dataset.initialLang) return;
    // A late entry should hydrate the now-visible English page.
    delete html.dataset.initialLang;
    html.style.visibility = "";
    document.title = fallbackTitle;
  }

  // A stalled module also delays DOMContentLoaded, so bound the wait independently.
  const timeout = window.setTimeout(restoreFallback, 10_000);
  document.addEventListener("DOMContentLoaded", () => {
    window.clearTimeout(timeout);
    restoreFallback();
  }, { once: true });
}
