import { useTranslation } from 'react-i18next';
import { formatDisplayDate, isSupportedLanguage, type SupportedLanguage } from '@resiva/i18n';
import { formatDateTime } from './dateTime';

export function useLanguage(): SupportedLanguage {
  const { i18n } = useTranslation();
  return isSupportedLanguage(i18n.language) ? i18n.language : 'en-CA';
}

/** 按所选语言显示存下的时间戳（设备当地的日期和时间）。 */
export function useDisplayDateTime(): (dateTime: string) => string {
  const language = useLanguage();
  return (dateTime) => formatDateTime(dateTime, language);
}

/** 按所选语言显示 ISO 日期（WF5）。 */
export function useDisplayDate(): (iso: string) => string {
  const language = useLanguage();
  return (iso) => formatDisplayDate(iso, language);
}
