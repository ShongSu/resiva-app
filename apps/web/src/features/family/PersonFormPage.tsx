import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'react-router';
import type { Id } from '@resiva/domain';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { ApplicationsSection } from './ApplicationsSection';
import { CoverageSection } from './CoverageSection';
import { DocumentsSection } from './DocumentsSection';
import { ManageSection } from './ManageSection';
import { ProfileSection } from './ProfileSection';
import { SpecialCasesSection } from './SpecialCasesSection';
import { StatusTimelineSection } from './StatusTimelineSection';
import { usePersonSnapshot } from './usePersonSnapshot';

/**
 * 人员详情页（functional-spec WF6）：七个可折叠分组，id 为 section-profile 等。
 * 地址带 #section-... 时滚动到该分组、展开并把焦点移到标题（U4 的"去补充"按钮用它）。
 * 新建人员时只有"档案"分组。
 */
type SectionId =
  'profile' | 'status' | 'coverage' | 'special' | 'documents' | 'applications' | 'manage';

function Section({ id, children }: { id: SectionId; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <details
      id={`section-${id}`}
      open
      className="rounded-lg border border-border p-4"
      data-testid={`section-${id}`}
    >
      <summary
        className="min-h-11 cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        data-testid={`section-${id}-summary`}
      >
        <h2 className="inline text-lg font-semibold">{t(`detail.sections.${id}`)}</h2>
      </summary>
      <div className="grid gap-3 pt-3">{children}</div>
    </details>
  );
}

/** 地址带 #section-... 时展开并聚焦该分组的标题。 */
function useSectionAnchor(ready: boolean) {
  const { hash } = useLocation();
  React.useEffect(() => {
    if (!ready || !hash.startsWith('#section-')) return;
    const element = document.getElementById(hash.slice(1));
    if (!(element instanceof HTMLDetailsElement)) return;
    element.open = true;
    element.scrollIntoView?.({ block: 'start' });
    element.querySelector('summary')?.focus();
  }, [ready, hash]);
}

function PersonDetail({ personId }: { personId: Id }) {
  const { t } = useTranslation();
  const snapshot = usePersonSnapshot(personId);
  useSectionAnchor(snapshot !== null && snapshot !== 'missing');
  if (snapshot === null) return <p role="status">{t('app.loading')}</p>;
  if (snapshot === 'missing') {
    return <p data-testid="person-form-not-found">{t('family.notFound')}</p>;
  }
  return (
    <div className="grid gap-4" data-testid="person-detail">
      <PerfMark name={PERF_MARKS.personDetailReady} />
      <h1 className="text-2xl font-bold">{snapshot.profile.nickname}</h1>
      <Section id="profile">
        <ProfileSection profile={snapshot.profile} />
      </Section>
      <Section id="status">
        <StatusTimelineSection profileId={personId} periods={snapshot.statusPeriods} />
      </Section>
      <Section id="coverage">
        <CoverageSection profileId={personId} />
      </Section>
      <Section id="special">
        <SpecialCasesSection
          profileId={personId}
          exceptions={snapshot.ruleExceptions}
          exclusions={snapshot.exclusionPeriods}
        />
      </Section>
      <Section id="documents">
        <DocumentsSection profileId={personId} documents={snapshot.documents} />
      </Section>
      <Section id="applications">
        <ApplicationsSection profileId={personId} statusPeriods={snapshot.statusPeriods} />
      </Section>
      <Section id="manage">
        <ManageSection person={snapshot.profile} />
      </Section>
    </div>
  );
}

export function PersonFormPage() {
  const { t } = useTranslation();
  const { personId } = useParams();
  // 新建→详情的切换和换人都重新建立页面状态。
  if (personId) return <PersonDetail key={personId} personId={personId} />;
  return (
    <div className="grid gap-4" data-testid="person-new">
      <h1 className="text-2xl font-bold">{t('family.newPerson')}</h1>
      <Section id="profile">
        <ProfileSection profile={null} />
      </Section>
    </div>
  );
}
