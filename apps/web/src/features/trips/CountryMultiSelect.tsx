import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { isTripCountryCode, TRIP_COUNTRY_CODES } from '@resiva/domain';
import { formatCountryName, sortCountryCodes } from '@resiva/i18n';
import { Button, Input, Label } from '@resiva/ui';
import { useLanguage } from '../../lib/useLanguage';

const MAX_SHOWN = 40;

/**
 * 目的地（国家多选）：已选项是可删除的标签，输入文字过滤列表，上下键选择、回车添加，纯键盘可操作。
 * 国家名称按当前语言用 Intl.DisplayNames 显示并排序；旧数据里的自由文本显示为"未识别：原文"，
 * 必须删除后才能保存（V7）。readOnly 时只显示标签。
 */
export function CountryMultiSelect({
  value,
  onChange,
  readOnly = false,
  error,
}: {
  value: ReadonlyArray<string>;
  onChange: (next: string[]) => void;
  readOnly?: boolean;
  error?: string | undefined;
}) {
  const { t } = useTranslation();
  const language = useLanguage();
  const [text, setText] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const sorted = React.useMemo(() => sortCountryCodes(TRIP_COUNTRY_CODES, language), [language]);
  const needle = text.trim().toLowerCase();
  const options = sorted
    .filter((code) => !value.includes(code))
    .filter(
      (code) =>
        needle === '' ||
        code.toLowerCase() === needle ||
        formatCountryName(code, language).toLowerCase().includes(needle),
    )
    .slice(0, MAX_SHOWN);
  const activeIndex = Math.min(active, Math.max(options.length - 1, 0));

  function add(code: string) {
    onChange([...value, code]);
    setText('');
    setActive(0);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOpen(true);
      setActive(Math.min(activeIndex + 1, options.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(Math.max(activeIndex - 1, 0));
    } else if (event.key === 'Enter' && open && options[activeIndex]) {
      // 列表打开时回车只选择国家，不提交表单。
      event.preventDefault();
      add(options[activeIndex]!);
    } else if (event.key === 'Escape' && open) {
      // 先关列表，不让这次 Esc 关掉整个对话框。
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  const listId = 'trip-form-destination-list';
  const errorId = error ? 'trip-form-destinations-error' : undefined;
  return (
    <div className="grid gap-1.5" data-testid="trip-form-destinations">
      {readOnly ? (
        <p className="text-sm font-medium">{t('trips.destinations')}</p>
      ) : (
        <Label htmlFor="trip-form-destination-search">{t('trips.destinations')}</Label>
      )}
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={t('trips.destinations')}>
          {value.map((item) => {
            const known = isTripCountryCode(item);
            const label = known
              ? formatCountryName(item, language)
              : t('trips.destinationUnrecognized', { text: item });
            return (
              <li
                key={item}
                className={
                  known
                    ? 'inline-flex items-center gap-1 rounded-md bg-secondary pl-3 text-sm'
                    : 'inline-flex items-center gap-1 rounded-md border border-destructive pl-3 text-sm text-destructive'
                }
                data-testid="trip-form-destination-tag"
              >
                <span>{label}</span>
                {readOnly ? (
                  <span className="pr-3" />
                ) : (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t('trips.destinationRemove', {
                      country: known ? formatCountryName(item, language) : item,
                    })}
                    data-testid="trip-form-destination-remove-button"
                    onClick={() => onChange(value.filter((code) => code !== item))}
                  >
                    <X aria-hidden="true" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      {readOnly ? null : (
        <div className="relative">
          <Input
            id="trip-form-destination-search"
            role="combobox"
            aria-expanded={open && options.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && options[activeIndex]
                ? `trip-form-destination-${options[activeIndex]}`
                : undefined
            }
            aria-describedby={['trip-form-destinations-hint', errorId].filter(Boolean).join(' ')}
            aria-invalid={error ? true : undefined}
            autoComplete="off"
            value={text}
            placeholder={t('trips.destinationSearch')}
            data-testid="trip-form-destination-input"
            onChange={(event) => {
              setText(event.target.value);
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
          />
          {open && options.length > 0 ? (
            <ul
              id={listId}
              role="listbox"
              aria-label={t('trips.destinations')}
              className="absolute left-0 right-0 z-40 mt-1 max-h-56 overflow-y-auto rounded-md border border-border bg-card shadow-lg"
              data-testid="trip-form-destination-list"
            >
              {options.map((code, index) => (
                <li
                  key={code}
                  id={`trip-form-destination-${code}`}
                  role="option"
                  aria-selected={index === activeIndex}
                  className={
                    index === activeIndex
                      ? 'min-h-11 cursor-pointer bg-secondary px-3 py-2.5'
                      : 'min-h-11 cursor-pointer px-3 py-2.5'
                  }
                  data-testid={`trip-form-destination-option-${code}`}
                  // 先于输入框失去焦点触发，保证点击能选中。
                  onMouseDown={(event) => {
                    event.preventDefault();
                    add(code);
                  }}
                >
                  {formatCountryName(code, language)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      {readOnly ? null : (
        <p id="trip-form-destinations-hint" className="text-sm text-muted-foreground">
          {t('trips.destinationsHint')}
        </p>
      )}
      {error ? (
        <p
          id={errorId}
          className="text-sm text-destructive"
          data-testid="trip-form-destinations-error"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
