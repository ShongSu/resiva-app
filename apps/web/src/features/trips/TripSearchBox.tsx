import { useTranslation } from 'react-i18next';
import { Input, Label } from '@resiva/ui';

/** 搜索框：文字只留在组件状态里，过滤在内存中做，不调用存储，也不写 URL 或日志。 */
export function TripSearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="trip-search">{t('trips.searchLabel')}</Label>
      <Input
        id="trip-search"
        type="search"
        value={value}
        autoComplete="off"
        placeholder={t('trips.searchPlaceholder')}
        data-testid="trip-search-input"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
