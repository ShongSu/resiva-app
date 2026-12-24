import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import {
  addDays,
  compareIsoDate,
  isValidIsoDate,
  MAX_EVALUATION_DATES,
  type IsoDate,
} from '@resiva/domain';
import { Button, DateField } from '@resiva/ui';
import { useDisplayDate } from '../../lib/useLanguage';
import { evaluationLimit } from './plannedHelpers';

/**
 * 评估日期（functional-spec 第 5 节）：1 至 3 个日期，每个用共用日期字段；
 * 必须在今天到今天后五年之间且不重复。超出范围或重复时字段下方说明；
 * 这样的日期不参与计算（`validEvaluationDates`）。
 */

/** 每个日期的错误提示；有效时为 undefined。重复的日期只在后出现的那个上提示。 */
export function evaluationDateErrors(
  dates: ReadonlyArray<string>,
  today: IsoDate,
  messages: { range: string; duplicate: string },
): Array<string | undefined> {
  const limit = evaluationLimit(today);
  return dates.map((value, index) => {
    if (!isValidIsoDate(value)) return undefined;
    if (compareIsoDate(value, today) < 0 || compareIsoDate(value, limit) > 0) {
      return messages.range;
    }
    return dates.indexOf(value) < index ? messages.duplicate : undefined;
  });
}

/** 通过检查的日期，保持输入顺序。 */
export function validEvaluationDates(dates: ReadonlyArray<string>, today: IsoDate): IsoDate[] {
  const limit = evaluationLimit(today);
  const seen = new Set<string>();
  const valid: IsoDate[] = [];
  for (const value of dates) {
    if (
      isValidIsoDate(value) &&
      compareIsoDate(value, today) >= 0 &&
      compareIsoDate(value, limit) <= 0 &&
      !seen.has(value)
    ) {
      seen.add(value);
      valid.push(value);
    }
  }
  return valid;
}

export function EvaluationDatesField({
  dates,
  today,
  pastPlanNote,
  onChange,
}: {
  dates: ReadonlyArray<string>;
  today: IsoDate;
  /** 所选计划都已结束时，在日期旁注明"计划已结束，按今天对比"。 */
  pastPlanNote: boolean;
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const limit = evaluationLimit(today);
  const messages = {
    range: t('planner.evaluationDateRange', { to: display(limit) }),
    duplicate: t('planner.evaluationDateDuplicate'),
  };
  const errors = evaluationDateErrors(dates, today, messages);
  const full = dates.length >= MAX_EVALUATION_DATES;

  function add() {
    const valid = validEvaluationDates(dates, today);
    let next = addDays(valid[valid.length - 1] ?? today, 1);
    if (compareIsoDate(next, limit) > 0) next = limit;
    onChange([...dates, next]);
  }

  return (
    <fieldset className="grid gap-3 border-0 p-0" data-testid="evaluation-dates">
      <legend className="mb-1 text-sm font-medium">{t('planner.evaluationDates')}</legend>
      {pastPlanNote ? (
        <p className="text-sm text-muted-foreground" data-testid="evaluation-past-note">
          {t('planner.pastPlanNote')}
        </p>
      ) : null}
      {dates.map((value, index) => (
        <div
          key={index}
          className="flex items-start gap-2"
          data-testid={`evaluation-date-${index}`}
        >
          <div className="min-w-0 flex-1">
            <DateField
              id={`evaluation-date-${index}`}
              label={t('planner.evaluationDateLabel', { index: index + 1 })}
              value={value}
              onChange={(next) => onChange(dates.map((old, at) => (at === index ? next : old)))}
              testId={`evaluation-date-${index}`}
              min={today}
              max={limit}
              maxMessage={messages.range}
              referenceDate={today}
              error={errors[index]}
            />
          </div>
          {dates.length > 1 ? (
            <Button
              variant="ghost"
              size="icon"
              className="mt-7"
              aria-label={t('planner.removeEvaluationDate', { index: index + 1 })}
              data-testid={`evaluation-date-${index}-remove`}
              onClick={() => onChange(dates.filter((_, at) => at !== index))}
            >
              <X aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      ))}
      <div className="grid justify-items-start gap-1">
        <Button
          variant="outline"
          size="sm"
          disabled={full}
          data-testid="evaluation-date-add"
          onClick={add}
        >
          <Plus aria-hidden="true" />
          {t('planner.addEvaluationDate')}
        </Button>
        {full ? (
          <p className="text-sm text-muted-foreground" data-testid="evaluation-date-limit">
            {t('planner.evaluationDateLimit', { max: MAX_EVALUATION_DATES })}
          </p>
        ) : null}
      </div>
    </fieldset>
  );
}
