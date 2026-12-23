import * as React from 'react';
import { isStorageFailure, type Id, type TripListItem } from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';

export type FreshTrip =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly item: TripListItem }
  | { readonly status: 'missing' }
  | { readonly status: 'failed'; readonly code: string };

/**
 * 打开编辑或删除时重新读取一次这次出行的完整数据（含全部参与记录），
 * 避免用到列表里过期的内容；基准指纹（basis）也由这次读到的数据算出（WF2 第 1 步，NFR 设计）。
 */
export function useFreshTrip(tripId: Id, profileId: Id): FreshTrip {
  const { services } = useApp();
  const [fresh, setFresh] = React.useState<FreshTrip>({ status: 'loading' });
  React.useEffect(() => {
    let active = true;
    services.facts.listTrips({ profileId }).then(
      (items) => {
        if (!active) return;
        const item = items.find((candidate) => candidate.trip.id === tripId);
        setFresh(item ? { status: 'ready', item } : { status: 'missing' });
      },
      (error: unknown) => {
        const code = isStorageFailure(error) ? error.reason : 'STORAGE_OPEN_FAILED';
        logErrorCode(code);
        if (active) setFresh({ status: 'failed', code });
      },
    );
    return () => {
      active = false;
    };
  }, [services, tripId, profileId]);
  return fresh;
}
