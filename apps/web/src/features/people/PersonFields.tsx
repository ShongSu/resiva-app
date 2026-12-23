import { useTranslation } from 'react-i18next';
import type { IsoDate, PersonInput } from '@resiva/domain';
import { DateField, Input, Label, Select } from '@resiva/ui';
import type { FieldErrors } from '../../lib/issues';

/**
 * 引导第 3 步和"编辑人员"共用的字段（functional-spec WF1 第 4 步、WF2 第 2 步）：
 * 昵称、基本国家、开始记录日期，PR 获批日期选填。没有证件号、真实姓名或照片字段（AC2.1.2）。
 */
export interface PersonFormValues {
  readonly nickname: string;
  readonly homeCountry: 'CA';
  readonly trackingStartDate: string;
  readonly prStartDate: string;
}

export const EMPTY_PERSON_VALUES: PersonFormValues = {
  nickname: '',
  homeCountry: 'CA',
  trackingStartDate: '',
  prStartDate: '',
};

export function toPersonInput(values: PersonFormValues): PersonInput {
  return {
    nickname: values.nickname,
    homeCountry: values.homeCountry,
    trackingStartDate: values.trackingStartDate,
  };
}

/** 字段名 → 元素 id，用于提交失败后把焦点移到第一个出错的字段。 */
export function personFieldIds(prefix: string): Array<[string, string]> {
  return [
    ['nickname', `${prefix}-nickname`],
    ['trackingStartDate', `${prefix}-tracking-start`],
    ['prStartDate', `${prefix}-pr-start`],
  ];
}

export function PersonFields({
  prefix,
  values,
  errors,
  today,
  onChange,
  autoFocus = false,
  showPrStart = true,
}: {
  prefix: string;
  values: PersonFormValues;
  errors: FieldErrors;
  today: IsoDate;
  onChange: (values: PersonFormValues) => void;
  autoFocus?: boolean;
  /** 编辑已有人员时不显示：PR 区间在"身份时间线"里维护。 */
  showPrStart?: boolean;
}) {
  const { t } = useTranslation();
  const set = (patch: Partial<PersonFormValues>) => onChange({ ...values, ...patch });
  const nicknameId = `${prefix}-nickname`;
  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor={nicknameId}>{t('person.nickname')}</Label>
        <Input
          id={nicknameId}
          value={values.nickname}
          autoComplete="off"
          autoFocus={autoFocus}
          aria-invalid={errors.nickname ? true : undefined}
          aria-describedby={`${nicknameId}-hint${errors.nickname ? ` ${nicknameId}-error` : ''}`}
          data-testid={`${prefix}-nickname-input`}
          onChange={(event) => set({ nickname: event.target.value })}
        />
        <p id={`${nicknameId}-hint`} className="text-sm text-muted-foreground">
          {t('person.nicknameHint')}
        </p>
        {errors.nickname ? (
          <p
            id={`${nicknameId}-error`}
            className="text-sm text-destructive"
            data-testid={`${prefix}-nickname-error`}
          >
            {errors.nickname}
          </p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${prefix}-home-country`}>{t('person.homeCountry')}</Label>
        <Select
          id={`${prefix}-home-country`}
          value={values.homeCountry}
          data-testid={`${prefix}-home-country-select`}
          onChange={() => set({ homeCountry: 'CA' })}
        >
          <option value="CA">{t('person.canada')}</option>
        </Select>
      </div>
      <DateField
        id={`${prefix}-tracking-start`}
        label={t('person.trackingStartDate')}
        value={values.trackingStartDate}
        onChange={(trackingStartDate) => set({ trackingStartDate })}
        testId={`${prefix}-tracking-start`}
        max={today}
        error={errors.trackingStartDate}
        required
      />
      {showPrStart ? (
        <DateField
          id={`${prefix}-pr-start`}
          label={t('person.prStartDate')}
          value={values.prStartDate}
          onChange={(prStartDate) => set({ prStartDate })}
          testId={`${prefix}-pr-start`}
          max={today}
          hint={t('person.prStartDateHint')}
          error={errors.prStartDate}
        />
      ) : null}
    </div>
  );
}
