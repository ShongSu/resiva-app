import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Archive, ArchiveRestore, TriangleAlert } from 'lucide-react';
import type { DeletePersonSummary, PersonProfile } from '@resiva/domain';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { runSave } from '../../lib/save';

/** "管理"分组（functional-spec WF1 第 3 步、WF2）：归档、恢复和永久删除。 */
const SUMMARY_KEYS = [
  'statusPeriods',
  'coveragePeriods',
  'ruleExceptions',
  'exclusionPeriods',
  'documents',
  'applications',
  'participations',
] as const;

export function ArchiveDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = React.useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setFailed(false);
          onClose();
        }
      }}
    >
      <DialogContent closeLabel={t('common.close')} data-testid="archive-dialog">
        <DialogTitle>{t('manage.archiveTitle')}</DialogTitle>
        <DialogDescription>{t('manage.archiveBody')}</DialogDescription>
        {failed ? (
          <p role="alert" className="text-destructive">
            {t('errors.saveFailed')}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" data-testid="archive-cancel-button">
              {t('common.cancel')}
            </Button>
          </DialogClose>
          <Button
            data-testid="archive-confirm-button"
            onClick={async () => {
              if (!(await onConfirm())) setFailed(true);
            }}
          >
            {t('manage.archiveConfirm')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

type Preview =
  | { readonly state: 'loading' }
  | { readonly state: 'error' }
  | { readonly state: 'ready'; readonly summary: DeletePersonSummary };

function DeleteBody({
  person,
  cancelRef,
}: {
  person: PersonProfile;
  cancelRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { services } = useApp();
  const [preview, setPreview] = React.useState<Preview>({ state: 'loading' });
  const [deleting, setDeleting] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    runSave(() => services.facts.previewDeletePerson(person.id)).then((outcome) => {
      if (!active) return;
      setPreview(
        outcome.kind === 'ok' ? { state: 'ready', summary: outcome.value } : { state: 'error' },
      );
    });
    return () => {
      active = false;
    };
  }, [services, person.id]);

  async function confirm() {
    setDeleting(true);
    setFailed(false);
    const outcome = await runSave(() => services.facts.deletePerson(person.id));
    if (outcome.kind === 'ok') {
      navigate('/family', {
        replace: true,
        state: { deleted: person.nickname, summary: outcome.value },
      });
      return;
    }
    setDeleting(false);
    setFailed(true);
  }

  return (
    <>
      <DialogTitle>{t('manage.deleteTitle')}</DialogTitle>
      <DialogDescription>{t('manage.deleteWarning')}</DialogDescription>
      {preview.state === 'loading' ? (
        <p role="status" data-testid="delete-counting">
          {t('manage.counting')}
        </p>
      ) : null}
      {preview.state === 'error' ? (
        <p role="alert" className="text-destructive" data-testid="delete-preview-failed">
          {t('manage.previewFailed')}
        </p>
      ) : null}
      {preview.state === 'ready' ? (
        <div data-testid="delete-summary">
          <p>{t('manage.willDelete')}</p>
          <ul className="list-disc pl-5">
            {SUMMARY_KEYS.map((key) => (
              <li key={key} data-testid={`delete-summary-${key}`}>
                {t(`manage.${key}`, { count: preview.summary[key] })}
              </li>
            ))}
            {preview.summary.plannedParticipations > 0 ? (
              <li data-testid="delete-summary-plannedParticipations">
                {t('manage.plannedParticipations', {
                  count: preview.summary.plannedParticipations,
                })}
              </li>
            ) : null}
          </ul>
          {preview.summary.plannedTripsRemoved > 0 ? (
            <p className="mt-2 font-medium" data-testid="delete-summary-plannedTrips">
              {t('manage.plannedTripsRemoved', { count: preview.summary.plannedTripsRemoved })}
            </p>
          ) : null}
          <p className="mt-2 font-medium" data-testid="delete-summary-trips">
            {t('manage.tripsRemoved', { count: preview.summary.tripsRemoved })}
          </p>
        </div>
      ) : null}
      {failed ? (
        <p role="alert" className="text-destructive" data-testid="delete-failed">
          {t('manage.deleteFailed')}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button ref={cancelRef} variant="outline" data-testid="delete-cancel-button">
            {t('common.cancel')}
          </Button>
        </DialogClose>
        <Button
          variant="destructive"
          disabled={preview.state !== 'ready' || deleting}
          data-testid="delete-confirm-button"
          onClick={confirm}
        >
          <TriangleAlert aria-hidden="true" />
          {deleting ? t('manage.deleting') : t('manage.delete')}
        </Button>
      </div>
    </>
  );
}

export function DeletePersonDialog({
  open,
  person,
  onClose,
}: {
  open: boolean;
  person: PersonProfile;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const cancelRef = React.useRef<HTMLButtonElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        closeLabel={t('common.close')}
        data-testid="delete-dialog"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        {open ? <DeleteBody person={person} cancelRef={cancelRef} /> : null}
      </DialogContent>
    </Dialog>
  );
}

export function ManageSection({ person }: { person: PersonProfile }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { services } = useApp();
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  async function setArchived(archived: boolean): Promise<boolean> {
    const outcome = await runSave(() => services.facts.setArchived(person.id, archived));
    if (outcome.kind !== 'ok') return false;
    setArchiveOpen(false);
    if (archived) navigate('/family');
    return true;
  }

  return (
    <div className="grid gap-3" data-testid="manage-section">
      {person.archived ? (
        <p data-testid="manage-archived-note">{t('manage.archivedNote')}</p>
      ) : null}
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {person.archived ? (
          <Button
            variant="outline"
            data-testid="manage-restore-button"
            onClick={async () => setFailed(!(await setArchived(false)))}
          >
            <ArchiveRestore aria-hidden="true" />
            {t('manage.restore')}
          </Button>
        ) : (
          <Button
            variant="outline"
            data-testid="manage-archive-button"
            onClick={() => setArchiveOpen(true)}
          >
            <Archive aria-hidden="true" />
            {t('manage.archive')}
          </Button>
        )}
        <Button
          variant="destructive"
          data-testid="manage-delete-button"
          onClick={() => setDeleteOpen(true)}
        >
          <TriangleAlert aria-hidden="true" />
          {t('manage.delete')}
        </Button>
      </div>
      <ArchiveDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => setArchived(true)}
      />
      <DeletePersonDialog open={deleteOpen} person={person} onClose={() => setDeleteOpen(false)} />
    </div>
  );
}
