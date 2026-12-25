import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { Button } from '@resiva/ui';
import { useCountsText } from '../backup/useCountsText';

/** 恢复成功后 `ReadyApp` 经路由 state 带到总览的摘要。 */
export interface RestoreNoticeState {
  readonly restoreSummary: { readonly people: number; readonly trips: number };
}

function readSummary(state: unknown): { people: number; trips: number } | null {
  if (typeof state !== 'object' || state === null || !('restoreSummary' in state)) return null;
  const summary = (state as { restoreSummary: unknown }).restoreSummary;
  if (typeof summary !== 'object' || summary === null) return null;
  const { people, trips } = summary as { people?: unknown; trips?: unknown };
  return typeof people === 'number' && typeof trips === 'number' ? { people, trips } : null;
}

/**
 * 恢复成功后总览顶部的可关闭结果提示。摘要只存在于这个组件的状态里：
 * 读到路由 state 后立刻把 state 清掉，所以刷新页面后不再显示。
 */
export function RestoreDoneNotice() {
  const { t } = useTranslation();
  const counts = useCountsText();
  const location = useLocation();
  const navigate = useNavigate();
  const incoming = readSummary(location.state);
  const incomingPeople = incoming?.people;
  const incomingTrips = incoming?.trips;
  const [summary, setSummary] = React.useState<{ people: number; trips: number } | null>(null);

  React.useEffect(() => {
    if (incomingPeople === undefined || incomingTrips === undefined) return;
    setSummary({ people: incomingPeople, trips: incomingTrips });
    navigate('.', { replace: true, state: null });
  }, [incomingPeople, incomingTrips, navigate]);

  if (summary === null) return null;
  return (
    <section
      role="status"
      className="grid min-w-0 gap-2 rounded-md border-2 border-border p-3"
      data-testid="restore-done-notice"
    >
      <p className="break-words text-base" data-testid="restore-done-notice-text">
        {t('backup.restore.done', {
          people: counts.people(summary.people),
          trips: counts.trips(summary.trips),
        })}
      </p>
      <Button
        variant="outline"
        className="min-h-11 min-w-11 justify-self-start"
        data-testid="restore-done-notice-dismiss-button"
        onClick={() => setSummary(null)}
      >
        {t('common.close')}
      </Button>
    </section>
  );
}
