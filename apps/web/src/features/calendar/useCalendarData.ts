import * as React from 'react';
import type { Id, PersonFactsSnapshot, PlannedTripWithParticipations } from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';

export interface CalendarData {
  /** 当前人员的快照；还没读到（或刚换了人）时为 null。 */
  readonly snapshot: PersonFactsSnapshot | null;
  /** 全部计划；还没读到时为 null。 */
  readonly planned: ReadonlyArray<PlannedTripWithParticipations> | null;
  readonly failed: boolean;
  readonly retry: () => void;
}

/**
 * 日历的数据（performance-design 第 4 节）：
 * - 快照：当前人员，自己调用一次 `getPersonSnapshot`。`profileIds` 含当前人员、且 kind 为
 *   person、status、coverage、trip、special 时重读；restore、reset 也重读。
 * - 计划：调用一次 `listPlannedTrips`，换人不重读（只重新筛选）；kind 为 planned（或 restore、reset）时重读。
 * - document 和 settings 不影响日历，不重读。换月只重算，不在这里。
 * 读取失败记 `CALENDAR_FAILED`，由界面显示出错视图。
 */
export function useCalendarData(personId: Id): CalendarData {
  const { services } = useApp();
  const [snapshot, setSnapshot] = React.useState<{
    personId: Id;
    value: PersonFactsSnapshot;
  } | null>(null);
  const [planned, setPlanned] = React.useState<ReadonlyArray<PlannedTripWithParticipations> | null>(
    null,
  );
  // 两路读取各记各的失败：一路成功不能抹掉另一路的失败。
  const [snapshotFailed, setSnapshotFailed] = React.useState(false);
  const [plannedFailed, setPlannedFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    const fail = () => {
      logErrorCode('CALENDAR_FAILED');
      if (active) setSnapshotFailed(true);
    };
    const load = () =>
      services.facts.getPersonSnapshot(personId).then((result) => {
        if (!active) return;
        if (result.ok) {
          setSnapshot({ personId, value: result.value });
          setSnapshotFailed(false);
        } else {
          fail();
        }
      }, fail);
    void load();
    const unsubscribe = services.bus.subscribe((event) => {
      const isFact =
        event.kind === 'person' ||
        event.kind === 'status' ||
        event.kind === 'coverage' ||
        event.kind === 'trip' ||
        event.kind === 'special';
      if (event.kind === 'restore' || event.kind === 'reset') void load();
      else if (isFact && event.profileIds.includes(personId)) void load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, personId, attempt]);

  React.useEffect(() => {
    let active = true;
    const load = () =>
      services.planner.listPlannedTrips().then(
        (result) => {
          if (!active) return;
          setPlanned(result.items);
          setPlannedFailed(false);
        },
        () => {
          logErrorCode('CALENDAR_FAILED');
          if (active) setPlannedFailed(true);
        },
      );
    void load();
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind === 'planned' || event.kind === 'restore' || event.kind === 'reset') {
        void load();
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, attempt]);

  const retry = React.useCallback(() => {
    setSnapshotFailed(false);
    setPlannedFailed(false);
    setAttempt((current) => current + 1);
  }, []);

  return {
    snapshot: snapshot !== null && snapshot.personId === personId ? snapshot.value : null,
    planned,
    failed: snapshotFailed || plannedFailed,
    retry,
  };
}
