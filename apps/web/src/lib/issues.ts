import type { TFunction } from 'i18next';
import type { DomainError, Issue } from '@resiva/domain';

/** 字段名 → 已翻译的错误提示。 */
export type FieldErrors = Partial<Record<string, string>>;

function fieldOf(issue: Issue): string {
  const named = [...issue.path].reverse().find((key) => typeof key === 'string');
  return typeof named === 'string' ? named : 'form';
}

/** 把存储接口返回的错误代码翻译成所选语言（契约第 1 节）。 */
export function issueMessage(t: TFunction, issue: Issue): string {
  const field = fieldOf(issue);
  const specific = `validation.${issue.code}_${field}`;
  return t(specific, { defaultValue: t(`validation.${issue.code}`) });
}

export function fieldErrorsFrom(t: TFunction, error: DomainError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = fieldOf(issue);
    errors[field] ??= issueMessage(t, issue);
  }
  return errors;
}

/** 重叠错误（身份区间或特殊情况）里冲突记录的 id；不是重叠错误时返回 null。 */
export function overlapConflictId(error: DomainError): string | null {
  if (error.code !== 'STATUS_OVERLAP' && error.code !== 'SPECIAL_OVERLAP') return null;
  return error.issues.find((issue) => issue.conflictingId)?.conflictingId ?? '';
}

/** 提交失败后把焦点移到第一个出错的字段（frontend-components 3.1）。 */
export function focusFirstError(
  fieldIds: ReadonlyArray<[field: string, elementId: string]>,
  errors: FieldErrors,
): void {
  const first = fieldIds.find(([field]) => errors[field]);
  if (first) {
    document.getElementById(first[1])?.focus();
  }
}
