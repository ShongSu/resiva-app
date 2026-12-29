import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type { Application, ApplicationKind, ApplicationStep, Id } from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode } from '../../lib/logErrorCode';

/**
 * 读出这个人的全部申请；`application`、`person`、`restore`、`reset` 通知到来时重新读取
 * （ADR-003，领域设计审阅 R-02）。读完之前返回 null。
 * 申请不经过计算入口，也不在 PersonFactsSnapshot 里（NFR3.3）。
 */
export function useApplications(profileId: Id): ReadonlyArray<Application> | null {
  const { services } = useApp();
  const [applications, setApplications] = React.useState<ReadonlyArray<Application> | null>(null);
  React.useEffect(() => {
    let active = true;
    const load = () =>
      services.facts.listApplicationsForProfiles([profileId]).then(
        (result) => active && setApplications(result.applications),
        () => logErrorCode('STORAGE_OPEN_FAILED'),
      );
    load();
    const unsubscribe = services.bus.subscribe((event) => {
      const relevant =
        event.kind === 'application' ||
        event.kind === 'person' ||
        event.kind === 'restore' ||
        event.kind === 'reset';
      if (relevant && event.profileIds.includes(profileId)) load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, profileId]);
  return applications;
}

/** 申请和步骤在界面上显示的名称（两个界面共用）。 */
export function useApplicationText() {
  const { t } = useTranslation();
  return React.useMemo(() => {
    const kindLabel = (kind: ApplicationKind) => t(`applications.kinds.${kind}`);
    return {
      kindLabel,
      /** "其他"类型显示它自己的名称。 */
      label: (app: Pick<Application, 'kind' | 'otherName'>) =>
        app.kind === 'other' ? (app.otherName ?? kindLabel('other')) : kindLabel(app.kind),
      presetName: (presetKey: string) => t(`applications.presets.${presetKey}`),
      stepName: (step: Pick<ApplicationStep, 'presetKey' | 'customName'>) =>
        step.presetKey !== undefined
          ? t(`applications.presets.${step.presetKey}`)
          : (step.customName ?? ''),
    };
  }, [t]);
}
