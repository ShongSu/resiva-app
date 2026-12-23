import { compareIsoDate, isValidIsoDate, sameDayYearsAfter, type IsoDate } from '@resiva/domain';

/** 计算日期最早的一天（security-design 5）。 */
export const EARLIEST_CALCULATION_DATE: IsoDate = '1900-01-01';

export type CalculationDateError = 'INVALID_DATE' | 'BEFORE_1900' | 'TOO_FAR_IN_FUTURE';

export type CalculationDateResult =
  | { readonly ok: true; readonly value: IsoDate }
  | { readonly ok: false; readonly error: CalculationDateError };

/**
 * 检查用户输入的计算日期：必须是真实存在的日历日、不早于 1900-01-01、不晚于今天起 5 年后。
 * 以设备时钟（注入的 today）为准；无效时不调用引擎，由界面保持上一个有效的日期。
 */
export function parseCalculationDate(value: string, today: IsoDate): CalculationDateResult {
  if (!isValidIsoDate(value)) return { ok: false, error: 'INVALID_DATE' };
  if (compareIsoDate(value, EARLIEST_CALCULATION_DATE) < 0) {
    return { ok: false, error: 'BEFORE_1900' };
  }
  if (compareIsoDate(value, sameDayYearsAfter(today, 5)) > 0) {
    return { ok: false, error: 'TOO_FAR_IN_FUTURE' };
  }
  return { ok: true, value };
}
