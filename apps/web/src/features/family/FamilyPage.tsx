import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import type { DeletePersonSummary } from '@resiva/domain';
import { Button } from '@resiva/ui';
import { PersonList } from './PersonList';

interface DeletedState {
  readonly deleted: string;
  readonly summary: DeletePersonSummary;
}

/** 删除成功后显示实际删除的数量（functional-spec WF2 第 6 步）。 */
function DeletedNotice({ deleted, summary }: DeletedState) {
  const { t } = useTranslation();
  const records =
    summary.statusPeriods +
    summary.coveragePeriods +
    summary.ruleExceptions +
    summary.exclusionPeriods +
    summary.documents +
    summary.applications +
    summary.participations;
  return (
    <div role="status" className="rounded-md border border-border p-3" data-testid="family-deleted">
      <p className="font-medium">{t('family.deleted', { name: deleted })}</p>
      <p>{t('family.deletedDetail', { count: records })}</p>
      {summary.tripsRemoved > 0 ? (
        <p>{t('family.deletedTrips', { count: summary.tripsRemoved })}</p>
      ) : null}
    </div>
  );
}

/** 家庭区域（functional-spec WF1）：人员列表；右上角"添加人员"。 */
export function FamilyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const deleted = (location.state as Partial<DeletedState> | null) ?? null;
  return (
    <div className="grid gap-5" data-testid="family-page">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('family.title')}</h1>
        <Button data-testid="family-add-person-button" onClick={() => navigate('/family/new')}>
          <Plus aria-hidden="true" />
          {t('family.addPerson')}
        </Button>
      </div>
      {deleted?.deleted && deleted.summary ? (
        <DeletedNotice deleted={deleted.deleted} summary={deleted.summary} />
      ) : null}
      <PersonList />
    </div>
  );
}
