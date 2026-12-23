import * as React from 'react';
import type { Id, PersonFactsSnapshot } from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';

/**
 * 读出这个人的全部事实；任何和他有关的改动通知到来时重新读取（契约 C3）。
 * 读不到（人员不存在）时返回 'missing'。
 */
export function usePersonSnapshot(profileId: Id): PersonFactsSnapshot | 'missing' | null {
  const { services } = useApp();
  const [snapshot, setSnapshot] = React.useState<PersonFactsSnapshot | 'missing' | null>(null);
  React.useEffect(() => {
    let active = true;
    const load = () =>
      services.facts.getPersonSnapshot(profileId).then(
        (result) => active && setSnapshot(result.ok ? result.value : 'missing'),
        () => logErrorCode('STORAGE_OPEN_FAILED'),
      );
    load();
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind !== 'settings' && event.profileIds.includes(profileId)) load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, profileId]);
  return snapshot;
}
