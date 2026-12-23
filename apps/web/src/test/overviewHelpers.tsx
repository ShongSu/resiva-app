import { act, fireEvent, screen } from '@testing-library/react';
import type {
  DocumentType,
  ExceptionCategory,
  ExclusionType,
  Id,
  StatusType,
} from '@resiva/domain';
import type { StorageServices } from '@resiva/persistence';

/** 总览和设置组件测试共用的小工具：只用虚构人物和写死的日期。 */

function must<T>(result: { ok: true; value: T } | { ok: false; error: { code: string } }): T {
  if (!result.ok) throw new Error(`SEED_FAILED ${result.error.code}`);
  return result.value;
}

export async function addStatus(
  services: StorageServices,
  profileId: Id,
  input: {
    statusType: StatusType;
    startDate: string;
    endDate: string | null;
    certainty?: 'confirmed' | 'estimated';
  },
): Promise<void> {
  must(await services.facts.saveStatusPeriod({ profileId, country: 'CA', ...input }));
}

export async function addCoverage(
  services: StorageServices,
  profileId: Id,
  startDate: string,
  endDate: string | null,
): Promise<void> {
  must(
    await services.facts.saveCoveragePeriod({
      profileId,
      startDate,
      endDate,
      initialLocation: 'CA',
      completenessAttested: true,
    }),
  );
}

export async function addException(
  services: StorageServices,
  profileId: Id,
  startDate: string,
  endDate: string,
  category: ExceptionCategory = 'accompanying-citizen',
): Promise<void> {
  must(await services.facts.saveRuleException({ profileId, category, startDate, endDate }));
}

export async function addExclusion(
  services: StorageServices,
  profileId: Id,
  exclusionType: ExclusionType,
  startDate: string,
  endDate: string,
): Promise<void> {
  must(await services.facts.saveExclusionPeriod({ profileId, exclusionType, startDate, endDate }));
}

export async function addDocument(
  services: StorageServices,
  profileId: Id,
  documentType: DocumentType,
  expiryDate: string,
  nickname?: string,
): Promise<Id> {
  const saved = must(
    await services.facts.saveDocument({
      profileId,
      documentType,
      expiryDate,
      ...(nickname ? { nickname } : {}),
    }),
  );
  return saved.id;
}

/** 展开"这是怎么算的"：jsdom 不会因点击 summary 触发 toggle，所以设 open 后手动触发。 */
export function openPanel(testId: string): HTMLDetailsElement {
  const details = screen.getByTestId(testId) as HTMLDetailsElement;
  act(() => {
    details.open = true;
    fireEvent(details, new Event('toggle'));
  });
  return details;
}
