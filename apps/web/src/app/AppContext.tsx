import * as React from 'react';
import type {
  Id,
  IsoDate,
  LocalSettings,
  LocalSettingsInput,
  PersonProfile,
  Result,
} from '@resiva/domain';
import type { StorageManagerLike, StorageServices } from '@resiva/persistence';

/**
 * 应用级共享状态：存储接口、"今天"、设置、人员列表和当前人员（frontend-components 2 AppShell）。
 * 只经存储接口访问数据，不直接碰 IndexedDB（契约 C1、C5）。
 */
export interface AppContextValue {
  readonly services: StorageServices;
  /** 设备当地的"今天"（functional-spec 第 2 节）。 */
  readonly today: () => IsoDate;
  readonly storageManager?: StorageManagerLike;
  readonly settings: LocalSettings;
  readonly updateSettings: (patch: Partial<LocalSettingsInput>) => Promise<Result<LocalSettings>>;
  /** 未归档的人（切换器、总览、出行表单用）。 */
  readonly people: ReadonlyArray<PersonProfile>;
  /** 包括已归档的人（家庭页面用）。 */
  readonly allPeople: ReadonlyArray<PersonProfile>;
  readonly peopleLoaded: boolean;
  readonly currentPersonId: Id | null;
  readonly setCurrentPersonId: (id: Id) => void;
}

export const AppContext = React.createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = React.useContext(AppContext);
  if (!value) {
    throw new Error('APP_CONTEXT_MISSING');
  }
  return value;
}

/** 当前人员；还没选过时取列表第一个人。 */
export function useCurrentPerson(): PersonProfile | null {
  const { people, currentPersonId } = useApp();
  return people.find((person) => person.id === currentPersonId) ?? people[0] ?? null;
}

interface PeopleState {
  /** 全部人员，包括已归档的。 */
  readonly all: ReadonlyArray<PersonProfile>;
  readonly loaded: boolean;
}

/** 读出人员列表（含已归档的）；人员有改动时重新读取（契约 C3）。 */
export function usePeopleList(services: StorageServices, initial: ReadonlyArray<PersonProfile>) {
  const [state, setState] = React.useState<PeopleState>({ all: initial, loaded: true });
  React.useEffect(() => {
    let active = true;
    const reload = () => {
      services.facts.listPeople({ includeArchived: true }).then(
        (all) => active && setState({ all, loaded: true }),
        () => active && setState((current) => ({ ...current, loaded: true })),
      );
    };
    const unsubscribe = services.bus.subscribe((event) => {
      if (event.kind === 'person' || event.kind === 'restore' || event.kind === 'reset') reload();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services]);
  const people = React.useMemo(() => state.all.filter((person) => !person.archived), [state.all]);
  return { people, allPeople: state.all, loaded: state.loaded };
}
