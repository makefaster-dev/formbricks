"use client";

import { type i18n as I18nInstance, createInstance } from "i18next";
import ICU from "i18next-icu";
import { ReactNode, use, useEffect, useState } from "react";
import { I18nextProvider, initReactI18next } from "react-i18next";

type TLocaleResources = Record<string, unknown>;

// One in-flight import per locale, shared by server renders and the client. On the server the
// import resolves before the HTML streams, so server-rendered pages carry their translated content
// instead of waiting for the browser to initialise i18n.
const localeResourceLoads = new Map<string, Promise<TLocaleResources>>();

const loadLocaleResources = (locale: string): Promise<TLocaleResources> => {
  let load = localeResourceLoads.get(locale);
  if (!load) {
    load = import(`../locales/${locale}.json`).then(
      (module: { default?: TLocaleResources }) => module.default ?? (module as TLocaleResources)
    );
    localeResourceLoads.set(locale, load);
  }
  return load;
};

// `initImmediate: false` makes init synchronous because the resources are already in memory, so the
// provider can render its children on the very first render -- no readiness gate, no blank frame.
// A fresh instance per provider keeps concurrent server renders with different locales isolated.
const createI18nForLocale = (
  locale: string,
  defaultLanguage: string,
  resources: TLocaleResources
): I18nInstance => {
  const instance = createInstance();
  instance
    .use(ICU)
    .use(initReactI18next)
    .init({
      lng: locale,
      fallbackLng: defaultLanguage,
      resources: { [locale]: { translation: resources } },
      interpolation: { escapeValue: false },
      initImmediate: false,
    });
  return instance;
};

interface I18nProviderProps {
  children: ReactNode;
  language: string;
  defaultLanguage: string;
}

export const I18nProvider = ({ children, language, defaultLanguage }: I18nProviderProps) => {
  const locale = language || defaultLanguage;
  const resources = use(loadLocaleResources(locale));
  const [i18nInstance] = useState(() => createI18nForLocale(locale, defaultLanguage, resources));

  // Handles a locale change after mount (e.g. the user switches their language): load the new
  // bundle, register it, then switch. The initial render never goes through here.
  useEffect(() => {
    if (i18nInstance.language === locale) {
      return;
    }

    let cancelled = false;

    void loadLocaleResources(locale).then((nextResources) => {
      if (cancelled) {
        return;
      }
      if (!i18nInstance.hasResourceBundle(locale, "translation")) {
        i18nInstance.addResourceBundle(locale, "translation", nextResources, true, true);
      }
      void i18nInstance.changeLanguage(locale);
    });

    return () => {
      cancelled = true;
    };
  }, [i18nInstance, locale]);

  return (
    <I18nextProvider data-testid="i18next-provider" i18n={i18nInstance}>
      {children}
    </I18nextProvider>
  );
};
