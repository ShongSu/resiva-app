import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import { addDays, compareIsoDate, sameDayYearsAfter, type IsoDate } from '@resiva/domain';
import { Button, DateField } from '@resiva/ui';
import {
  EARLIEST_CALCULATION_DATE,
  parseCalculationDate,
  type CalculationDateError,
} from '../../lib/calculationDate';
import { useDisplayDate } from '../../lib/useLanguage';

const ERROR_KEYS: Record<CalculationDateError, 'invalid' | 'tooEarly' | 'tooLate'> = {
  INVALID_DATE: 'invalid',
  BEFORE_1900: 'tooEarly',
  TOO_FAR_IN_FUTURE: 'tooLate',
};

/**
 * 计算日期选择器（functional-spec 第 2 节）。`value` 为 null 表示跟随今天；
 * 输入无效时只显示字段错误，保留上一个有效的日期，不通知调用方（不调用引擎）。
 */
export function CalculationDateBar({
  today,
  value,
  onChange,
}: {
  today: IsoDate;
  value: IsoDate | null;
  onChange: (value: IsoDate | null) => void;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const effective = value ?? today;
  const [draft, setDraft] = React.useState<string>(effective);
  const [error, setError] = React.useState<CalculationDateError | null>(null);

  // 有效日期变了（回到今天、跨日、选了新日期）：输入框跟着变，错误清掉。
  React.useEffect(() => {
    setDraft(effective);
    setError(null);
  }, [effective]);

  function changeDraft(next: string) {
    setDraft(next);
    const parsed = parseCalculationDate(next, today);
    if (parsed.ok) {
      setError(null);
      onChange(parsed.value);
    } else {
      setError(parsed.error);
    }
  }

  return (
    <section className="grid min-w-0 gap-2" data-testid="calculation-date-bar">
      <div className="max-w-xs min-w-0">
        <DateField
          id="calculation-date"
          label={t('result.calcDate.label')}
          value={draft}
          onChange={changeDraft}
          testId="calculation-date"
          min={EARLIEST_CALCULATION_DATE}
          max={sameDayYearsAfter(today, 5)}
          maxMessage={t('result.calcDate.tooLate')}
          error={error ? t(`result.calcDate.${ERROR_KEYS[error]}`) : undefined}
        />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <p className="min-w-0 break-words text-sm" data-testid="calculation-date-summary">
          {t('result.calcDate.current', { date: display(addDays(effective, -1)) })}
          {value === null ? ` · ${t('result.calcDate.followToday')}` : ''}
        </p>
        {value !== null ? (
          <Button
            variant="outline"
            size="sm"
            data-testid="calculation-date-today-button"
            onClick={() => onChange(null)}
          >
            {t('result.calcDate.backToToday')}
          </Button>
        ) : null}
      </div>
      {compareIsoDate(effective, today) > 0 ? (
        <p className="flex min-w-0 items-start gap-2 text-sm" data-testid="calculation-date-future">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{t('result.calcDate.future')}</span>
        </p>
      ) : null}
    </section>
  );
}
