import type { ComponentType } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./app";
import { loadLocale, type Lang } from "./i18n";

export async function mount(page: ComponentType) {
  const container = document.getElementById("root");
  if (!container) {
    throw new Error("The page is missing its #root element");
  }

  // Claim the language before DOMContentLoaded so the static fallback stays
  // hidden until React commits the translated content.
  const { dataset } = document.documentElement;
  const lang = dataset.initialLang as Lang | undefined;
  delete dataset.initialLang;
  const initialLocale = await loadLocale(lang ?? "en_us");
  const app = <App page={page} initialLocale={initialLocale} />;

  // Only the English catalog matches the static HTML.
  if (container.firstElementChild && initialLocale.lang === "en_us") {
    hydrateRoot(container, app);
  } else {
    createRoot(container).render(app);
  }
}
