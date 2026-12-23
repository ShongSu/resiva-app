import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  compareIsoDate,
  daysInMonth,
  formatIsoDate,
  isValidIsoDate,
  parseIsoDate,
  toDayNumber,
  type IsoDate,
} from '@resiva/domain';
import { formatMonthName, formatWeekdayNames, isSupportedLanguage } from '@resiva/i18n';
import { Button } from './button';
import { Input } from './input';
import { Label } from './label';
import { cn } from '../lib/utils';

/**
 * 共用日期输入（界面设计 Q3）：可以直接输入 YYYY-MM-DD，也可以点日历按钮选择；
 * 支持最大、最小日期限制。存储和输入都用 ISO 日期，显示格式由调用方决定。
 */
export interface DateFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly testId: string;
  readonly max?: IsoDate;
  readonly min?: IsoDate;
  /** 超过 max 时的提示；缺省为"不能是将来的日期"。 */
  readonly maxMessage?: string;
  /** 外部（存储接口或表单）给出的错误，优先显示。 */
  readonly error?: string;
  readonly hint?: string;
  readonly required?: boolean;
  /** 没有值也没有 max 时，日历先显示的月份。 */
  readonly referenceDate?: IsoDate;
  readonly autoFocus?: boolean;
  /** 禁用输入框和日历按钮（例如"仍在境外"时的返回日期）。 */
  readonly disabled?: boolean;
}

interface MonthCursor {
  readonly year: number;
  readonly month: number;
}

function initialMonth(props: DateFieldProps): MonthCursor {
  const source = [props.value, props.max, props.referenceDate, props.min].find(
    (candidate): candidate is string => !!candidate && isValidIsoDate(candidate),
  );
  const parsed = source ? parseIsoDate(source) : null;
  return parsed ? { year: parsed.year, month: parsed.month } : { year: 2000, month: 1 };
}

function shiftMonth({ year, month }: MonthCursor, delta: number): MonthCursor {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export const DateField = React.forwardRef<HTMLInputElement, DateFieldProps>(
  function DateField(props, ref) {
    const { id, label, value, onChange, testId, max, min, error, hint, required } = props;
    const { t, i18n } = useTranslation();
    const language = isSupportedLanguage(i18n.language) ? i18n.language : 'en-CA';
    const [localError, setLocalError] = React.useState<string | null>(null);
    const [isOpen, setIsOpen] = React.useState(false);
    const [cursor, setCursor] = React.useState<MonthCursor>(() => initialMonth(props));
    const inputRef = React.useRef<HTMLInputElement | null>(null);
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);

    const shownError = error ?? localError;
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = shownError ? `${id}-error` : undefined;

    function checkValue(candidate: string): string | null {
      if (candidate === '') return null;
      if (!isValidIsoDate(candidate)) return t('validation.INVALID_DATE');
      if (max && compareIsoDate(candidate, max) > 0) {
        return props.maxMessage ?? t('validation.FUTURE_DATE');
      }
      if (min && compareIsoDate(candidate, min) < 0) return t('validation.INVALID_DATE');
      return null;
    }

    function selectDay(iso: IsoDate) {
      onChange(iso);
      setLocalError(null);
      setIsOpen(false);
      inputRef.current?.focus();
    }

    function toggleCalendar() {
      if (!isOpen) setCursor(initialMonth(props));
      setIsOpen((open) => !open);
    }

    return (
      <div className="grid gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <div className="relative flex gap-2">
          <Input
            id={id}
            ref={inputRef}
            value={value}
            inputMode="numeric"
            autoComplete="off"
            placeholder={t('date.format')}
            required={required}
            disabled={props.disabled}
            autoFocus={props.autoFocus}
            aria-invalid={shownError ? true : undefined}
            aria-describedby={[hintId, errorId].filter(Boolean).join(' ') || undefined}
            data-testid={`${testId}-input`}
            onChange={(event) => {
              setLocalError(null);
              onChange(event.target.value.trim());
            }}
            onBlur={(event) => setLocalError(checkValue(event.target.value.trim()))}
          />
          <Button
            variant="outline"
            size="icon"
            aria-label={`${t('date.openPicker')}: ${label}`}
            disabled={props.disabled}
            aria-expanded={isOpen}
            aria-controls={`${id}-calendar`}
            data-testid={`${testId}-picker-button`}
            onClick={toggleCalendar}
          >
            <CalendarDays aria-hidden="true" />
          </Button>
          {isOpen ? (
            <CalendarGrid
              id={`${id}-calendar`}
              cursor={cursor}
              language={language}
              value={value}
              max={max}
              min={min}
              testId={testId}
              onMove={(delta) => setCursor((current) => shiftMonth(current, delta))}
              onSelect={selectDay}
              onClose={() => {
                setIsOpen(false);
                inputRef.current?.focus();
              }}
            />
          ) : null}
        </div>
        {hint ? (
          <p id={hintId} className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
        {shownError ? (
          <p id={errorId} className="text-sm text-destructive" data-testid={`${testId}-error`}>
            {shownError}
          </p>
        ) : null}
      </div>
    );
  },
);

interface CalendarGridProps {
  readonly id: string;
  readonly cursor: MonthCursor;
  readonly language: 'en-CA' | 'zh-Hans';
  readonly value: string;
  readonly max?: IsoDate;
  readonly min?: IsoDate;
  readonly testId: string;
  readonly onMove: (delta: number) => void;
  readonly onSelect: (iso: IsoDate) => void;
  readonly onClose: () => void;
}

function CalendarGrid(props: CalendarGridProps) {
  const { t } = useTranslation();
  const { cursor, language, value, max, min, testId } = props;
  const firstDay = formatIsoDate({ year: cursor.year, month: cursor.month, day: 1 });
  // 1970-01-01 是星期四；0 表示星期日。
  const leadingBlanks = (((toDayNumber(firstDay) + 4) % 7) + 7) % 7;
  const total = daysInMonth(cursor.year, cursor.month);
  const days = Array.from({ length: total }, (_, index) =>
    formatIsoDate({ year: cursor.year, month: cursor.month, day: index + 1 }),
  );
  const isDisabled = (iso: IsoDate) =>
    (max !== undefined && compareIsoDate(iso, max) > 0) ||
    (min !== undefined && compareIsoDate(iso, min) < 0);
  const title = t('date.monthYear', {
    month: formatMonthName(cursor.month, language),
    year: cursor.year,
  });

  return (
    <div
      id={props.id}
      role="dialog"
      aria-label={title}
      className="absolute left-0 top-full z-40 mt-1 w-[min(20rem,calc(100vw-2rem))] rounded-md border border-border bg-card p-2 shadow-lg"
      data-testid={`${testId}-calendar`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          props.onClose();
        }
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('date.previousMonth')}
          data-testid={`${testId}-previous-month`}
          onClick={() => props.onMove(-1)}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <p className="text-sm font-medium" aria-live="polite">
          {title}
        </p>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('date.nextMonth')}
          data-testid={`${testId}-next-month`}
          onClick={() => props.onMove(1)}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
      <div
        className="grid grid-cols-7 text-center text-xs text-muted-foreground"
        aria-hidden="true"
      >
        {formatWeekdayNames(language).map((name, index) => (
          <span key={index}>{name}</span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {days.map((iso) => (
          <button
            key={iso}
            type="button"
            className={cn(
              'h-11 rounded-md text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-30',
              iso === value && 'bg-primary text-primary-foreground hover:bg-primary/90',
            )}
            disabled={isDisabled(iso)}
            aria-label={iso}
            aria-pressed={iso === value}
            data-testid={`${testId}-day-${iso}`}
            onClick={() => props.onSelect(iso)}
          >
            {Number(iso.slice(8, 10))}
          </button>
        ))}
      </div>
    </div>
  );
}
