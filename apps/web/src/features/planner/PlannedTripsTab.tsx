import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { GitCompareArrows, Plus } from 'lucide-react';
import { MAX_SELECTED_PLANS, type Id, type PlannedTripWithParticipations } from '@resiva/domain';
import { Button } from '@resiva/ui';
import { useCurrentPerson } from '../../app/AppContext';
import { useTripList } from '../trips/useTripList';
import { ConvertToActualDialog } from './ConvertToActualDialog';
import { PlanComparisonPanel } from './PlanComparisonPanel';
import { overlapFlags, sortPlanned } from './plannedHelpers';
import { PlannedTripDeleteDialog } from './PlannedTripDeleteDialog';
import { PlannedTripFormDialog } from './PlannedTripFormDialog';
import { ConvertedPlansGroup, PlannedTripRow } from './PlannedTripList';
import { usePlanner } from './PlannerProvider';

/**
 * "计划"标签（functional-spec 第 4 节）：计划列表、勾选后对比、添加、编辑、删除、转为实际。
 * 有三种视图：加载中、读取出错、列表（空列表另有说明）。勾选的计划只放在内存里，不保存。
 * 计划永远不进入总览和实际结果（R1）：这里的数据只来自规划提供者。
 */
export function PlannedTripsTab() {
  const { t } = useTranslation();
  const person = useCurrentPerson();
  const { plans } = usePlanner();
  // 实际出行：用来标"与实际出行重叠"和判断"查看实际出行"能不能跳。
  const actual = useTripList({ profileId: 'all' });

  const [selection, setSelection] = React.useState<ReadonlySet<Id>>(new Set());
  const [comparing, setComparing] = React.useState(false);
  const [form, setForm] = React.useState<{ editing?: PlannedTripWithParticipations } | null>(null);
  const [deleting, setDeleting] = React.useState<PlannedTripWithParticipations | null>(null);
  const [removing, setRemoving] = React.useState<PlannedTripWithParticipations | null>(null);
  const [converting, setConverting] = React.useState<PlannedTripWithParticipations | null>(null);

  const profileId = person?.id ?? '';
  const visible = React.useMemo(
    () =>
      plans.items.filter((item) => item.participations.some((row) => row.profileId === profileId)),
    [plans.items, profileId],
  );
  const open = React.useMemo(
    () =>
      sortPlanned(
        visible.filter((item) => item.plannedTrip.status === 'planned'),
        profileId,
      ),
    [visible, profileId],
  );
  const converted = React.useMemo(
    () =>
      sortPlanned(
        visible.filter((item) => item.plannedTrip.status === 'converted'),
        profileId,
      ),
    [visible, profileId],
  );
  const flags = React.useMemo(
    () => overlapFlags(plans.items, actual.items ?? []),
    [plans.items, actual.items],
  );
  const actualTripIds = React.useMemo(
    () => new Set((actual.items ?? []).map((item) => item.trip.id)),
    [actual.items],
  );
  // 只认还在列表里、仍是"计划中"的勾选。
  const selected = React.useMemo(
    () => open.filter((item) => selection.has(item.plannedTrip.id)),
    [open, selection],
  );
  const full = selected.length >= MAX_SELECTED_PLANS;
  const showPanel = comparing && selected.length > 0;

  // 勾选都取消后收起对比面板；再勾选并点"对比"才重新出现。
  React.useEffect(() => {
    if (selected.length === 0) setComparing(false);
  }, [selected.length]);

  function toggle(id: Id, checked: boolean) {
    setSelection((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  if (!person) return null;

  return (
    <section className="grid gap-4" data-testid="trips-planned-tab">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('planner.title')}</h2>
        <Button data-testid="planned-add-button" onClick={() => setForm({})}>
          <Plus aria-hidden="true" />
          {t('planner.add')}
        </Button>
      </div>

      {!plans.loaded ? (
        <p role="status" data-testid="planned-loading">
          {t('app.loading')}
        </p>
      ) : plans.failed ? (
        <p role="alert" data-testid="planned-list-error">
          {t('planner.loadFailed', { code: 'PLANNER_FAILED' })}
        </p>
      ) : (
        <>
          {plans.skipped > 0 ? (
            <p role="status" className="text-sm" data-testid="planned-skipped">
              {t('planner.skipped', { count: plans.skipped })}
            </p>
          ) : null}

          {plans.items.length === 0 ? (
            <p data-testid="planned-empty">{t('planner.empty')}</p>
          ) : visible.length === 0 ? (
            <p data-testid="planned-empty-person">{t('planner.emptyForPerson')}</p>
          ) : null}

          {open.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                disabled={selected.length === 0}
                aria-describedby="planned-compare-hint"
                data-testid="planned-compare-button"
                onClick={() => setComparing(true)}
              >
                <GitCompareArrows aria-hidden="true" />
                {t('planner.compare')}
              </Button>
              <p
                id="planned-compare-hint"
                className="text-sm text-muted-foreground"
                aria-live="polite"
                data-testid="planned-compare-hint"
              >
                {selected.length === 0
                  ? t('planner.compareNeedsPlan')
                  : full
                    ? `${t('planner.selectedCount', { count: selected.length })} ${t('planner.selectLimit', { max: MAX_SELECTED_PLANS })}`
                    : t('planner.selectedCount', { count: selected.length })}
              </p>
            </div>
          ) : null}

          {showPanel ? <PlanComparisonPanel selected={selected} /> : null}

          {open.length > 0 ? (
            <ul
              className="grid gap-2"
              aria-label={t('planner.listCaption')}
              data-testid="planned-list"
            >
              {open.map((item) => (
                <PlannedTripRow
                  key={item.plannedTrip.id}
                  item={item}
                  profileId={profileId}
                  selected={selection.has(item.plannedTrip.id)}
                  selectDisabled={full && !selection.has(item.plannedTrip.id)}
                  flags={flags.get(item.plannedTrip.id)}
                  onToggle={toggle}
                  onEdit={(target) => setForm({ editing: target })}
                  onDelete={setDeleting}
                  onConvert={setConverting}
                />
              ))}
            </ul>
          ) : null}

          <ConvertedPlansGroup
            items={converted}
            profileId={profileId}
            actualTripIds={actualTripIds}
            onRemove={setRemoving}
          />
        </>
      )}

      <PlannedTripFormDialog
        open={form !== null}
        onOpenChange={(next) => {
          if (!next) setForm(null);
        }}
        defaultProfileId={person.id}
        editing={form?.editing}
      />
      {deleting ? (
        <PlannedTripDeleteDialog item={deleting} kind="delete" onClose={() => setDeleting(null)} />
      ) : null}
      {removing ? (
        <PlannedTripDeleteDialog item={removing} kind="remove" onClose={() => setRemoving(null)} />
      ) : null}
      {converting ? (
        <ConvertToActualDialog item={converting} onClose={() => setConverting(null)} />
      ) : null}
    </section>
  );
}
