import * as React from 'react';
import { isStorageFailure, type TripFilter, type TripListItem } from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';

interface TripListState {
  readonly key: string;
  readonly items: ReadonlyArray<TripListItem> | null;
  readonly errorCode: string | null;
}

/**
 * 读出出行列表；出行有改动（或整体恢复、重置）时重新读取（契约 C3）。
 * enabled 为 false 时不读取。条件不同的两次读取互不覆盖：只认当前条件的结果。
 */
export function useTripList(filter: TripFilter, enabled = true) {
  const { services } = useApp();
  const key = JSON.stringify(filter);
  const [state, setState] = React.useState<TripListState>({
    key: '',
    items: null,
    errorCode: null,
  });
  React.useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = () =>
      services.facts.listTrips(JSON.parse(key) as TripFilter).then(
        (items) => active && setState({ key, items, errorCode: null }),
        (error: unknown) => {
          const code = isStorageFailure(error) ? error.reason : 'STORAGE_OPEN_FAILED';
          logErrorCode(code);
          if (active) setState({ key, items: null, errorCode: code });
        },
      );
    void load();
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind === 'trip' || event.kind === 'restore' || event.kind === 'reset') void load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, key, enabled]);
  return state.key === key ? state : { key, items: null, errorCode: null };
}
