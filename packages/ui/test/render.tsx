import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { createI18n, type SupportedLanguage } from '@resiva/i18n';

export function renderWithI18n(ui: ReactElement, language: SupportedLanguage = 'en-CA') {
  const i18n = createI18n(language);
  return { i18n, ...render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>) };
}
