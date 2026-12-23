import { describe, expect, it } from 'vitest';
import {
  DocumentMetadataSchema,
  RuleExceptionSchema,
  validateDocumentInput,
  validateExclusionPeriodInput,
  validateRuleExceptionInput,
  validateStatusPeriodInput,
  type Result,
} from '../src';

const TODAY = '2026-12-22';
const PROFILE = '00000000-0000-4000-8000-000000000001';

const issuesOf = (result: Result<unknown>) =>
  result.ok ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.code}`);

describe('身份区间校验（U2）', () => {
  const base = {
    profileId: PROFILE,
    country: 'CA' as const,
    statusType: 'temporary-worker' as const,
    startDate: '2018-06-01',
    endDate: '2021-02-28',
  };

  it('五种身份类型和两种可信度都可以保存', () => {
    for (const statusType of [
      'permanent-resident',
      'temporary-visitor',
      'temporary-student',
      'temporary-worker',
      'protected-person',
    ] as const) {
      expect(validateStatusPeriodInput({ ...base, statusType }, TODAY).ok).toBe(true);
    }
    expect(validateStatusPeriodInput({ ...base, certainty: 'estimated' }, TODAY).ok).toBe(true);
  });

  it('T3：结束日期早于开始日期被拒绝', () => {
    expect(issuesOf(validateStatusPeriodInput({ ...base, endDate: '2018-05-31' }, TODAY))).toEqual([
      'endDate:END_BEFORE_START',
    ]);
  });

  it('T18：开始日期是将来的被拒绝；结束日期留空可以', () => {
    expect(
      issuesOf(
        validateStatusPeriodInput({ ...base, startDate: '2027-01-01', endDate: null }, TODAY),
      ),
    ).toEqual(['startDate:FUTURE_DATE']);
    expect(validateStatusPeriodInput({ ...base, endDate: null }, TODAY).ok).toBe(true);
  });

  it('未知的可信度被拒绝，备注超过 500 个字符被拒绝', () => {
    expect(issuesOf(validateStatusPeriodInput({ ...base, certainty: 'maybe' }, TODAY))).toEqual([
      'certainty:INVALID',
    ]);
    expect(issuesOf(validateStatusPeriodInput({ ...base, notes: 'x'.repeat(501) }, TODAY))).toEqual(
      ['notes:TOO_LONG'],
    );
  });
});

describe('PR 境外例外和入籍排除期校验', () => {
  const exception = {
    profileId: PROFILE,
    category: 'accompanying-citizen' as const,
    startDate: '2022-01-01',
    endDate: '2022-06-30',
  };
  const exclusion = {
    profileId: PROFILE,
    exclusionType: 'probation' as const,
    startDate: '2025-01-01',
    endDate: null,
  };

  it('T15：例外结束日期早于开始日期、开始日期是将来，分别被拒绝', () => {
    expect(
      issuesOf(validateRuleExceptionInput({ ...exception, endDate: '2021-12-31' }, TODAY)),
    ).toEqual(['endDate:END_BEFORE_START']);
    expect(
      issuesOf(
        validateRuleExceptionInput({ ...exception, startDate: '2027-01-01', endDate: null }, TODAY),
      ),
    ).toEqual(['startDate:FUTURE_DATE']);
  });

  it('例外：结束日期留空可以；缺类别被拒绝为 REQUIRED', () => {
    expect(validateRuleExceptionInput({ ...exception, endDate: null }, TODAY).ok).toBe(true);
    const { category: _category, ...withoutCategory } = exception;
    expect(issuesOf(validateRuleExceptionInput(withoutCategory, TODAY))).toEqual([
      'category:REQUIRED',
    ]);
  });

  it('T17：排除期结束日期是将来的可以保存；留空也可以', () => {
    expect(validateExclusionPeriodInput({ ...exclusion, endDate: '2027-06-30' }, TODAY).ok).toBe(
      true,
    );
    expect(validateExclusionPeriodInput(exclusion, TODAY).ok).toBe(true);
  });

  it('排除期：四种类别可保存，未知类别和过长备注被拒绝', () => {
    for (const exclusionType of ['incarceration', 'parole', 'probation', 'other'] as const) {
      expect(validateExclusionPeriodInput({ ...exclusion, exclusionType }, TODAY).ok).toBe(true);
    }
    expect(
      issuesOf(validateExclusionPeriodInput({ ...exclusion, exclusionType: 'jail' }, TODAY)),
    ).toEqual(['exclusionType:INVALID']);
    expect(
      issuesOf(validateExclusionPeriodInput({ ...exclusion, notes: 'y'.repeat(501) }, TODAY)),
    ).toEqual(['notes:TOO_LONG']);
  });

  it('例外：证据备注超过 500 个字符被拒绝；开始日期为空串当作缺失', () => {
    expect(
      issuesOf(validateRuleExceptionInput({ ...exception, evidenceNote: 'z'.repeat(501) }, TODAY)),
    ).toEqual(['evidenceNote:TOO_LONG']);
    expect(issuesOf(validateRuleExceptionInput({ ...exception, startDate: '' }, TODAY))).toEqual([
      'startDate:REQUIRED',
    ]);
  });

  it('实体结构：reviewState 只能是 unverified，ruleId 固定', () => {
    const record = {
      id: '00000000-0000-4000-8000-000000000002',
      profileId: PROFILE,
      ruleId: 'CA_PR_RESIDENCY',
      category: 'accompanying-citizen',
      startDate: '2022-01-01',
      endDate: null,
      reviewState: 'unverified',
    };
    expect(RuleExceptionSchema.safeParse(record).success).toBe(true);
    expect(RuleExceptionSchema.safeParse({ ...record, reviewState: 'verified' }).success).toBe(
      false,
    );
    expect(RuleExceptionSchema.safeParse({ ...record, ruleId: 'OTHER' }).success).toBe(false);
  });
});

describe('证件校验', () => {
  const document = {
    profileId: PROFILE,
    documentType: 'passport' as const,
    expiryDate: '2030-05-01',
  };

  it('T8：只填类型和到期日即可保存，到期日可以是将来', () => {
    expect(validateDocumentInput(document, TODAY).ok).toBe(true);
  });

  it('T19：缺到期日为 REQUIRED，昵称 41 个字符为 TOO_LONG，40 个可以', () => {
    const { expiryDate: _expiry, ...withoutExpiry } = document;
    expect(issuesOf(validateDocumentInput(withoutExpiry, TODAY))).toEqual(['expiryDate:REQUIRED']);
    expect(
      issuesOf(validateDocumentInput({ ...document, nickname: 'a'.repeat(41) }, TODAY)),
    ).toEqual(['nickname:TOO_LONG']);
    expect(validateDocumentInput({ ...document, nickname: 'a'.repeat(40) }, TODAY).ok).toBe(true);
  });

  it('昵称按字符计数，空白昵称被去掉；非法日期被拒绝', () => {
    const result = validateDocumentInput({ ...document, nickname: '  ' }, TODAY);
    expect(result.ok && 'nickname' in result.value).toBe(false);
    const named = validateDocumentInput({ ...document, nickname: ' Mom 的护照 ' }, TODAY);
    expect(named.ok && named.value.nickname).toBe('Mom 的护照');
    expect(
      issuesOf(validateDocumentInput({ ...document, expiryDate: '2030-02-30' }, TODAY)),
    ).toEqual(['expiryDate:INVALID_DATE']);
  });

  it('实体结构不含证件号字段：多余字段不会通过输入进入结果', () => {
    const result = validateDocumentInput({ ...document, number: 'X123' }, TODAY);
    expect(result.ok && 'number' in result.value).toBe(false);
    expect(
      DocumentMetadataSchema.safeParse({
        id: '00000000-0000-4000-8000-000000000003',
        ...document,
        documentType: 'visa',
      }).success,
    ).toBe(false);
  });
});
