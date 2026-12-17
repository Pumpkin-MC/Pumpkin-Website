import { StrictMode, type ComponentType } from "react";
import { I18nProvider, type Locale } from "./i18n";
import { PageMetadata } from "./i18n/PageMetadata";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";

export function App({ page: Page, initialLocale }: { page: ComponentType; initialLocale?: Locale }) {
  return (
    <StrictMode>
      <I18nProvider initialLocale={initialLocale}>
        <PageMetadata />
        <Header />
        <main>
          <Page />
        </main>
        <Footer />
      </I18nProvider>
    </StrictMode>
  );
}
