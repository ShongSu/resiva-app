import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { CircleAlert, Plus } from 'lucide-react';
import {
  compareIsoDate,
  DOCUMENT_TYPES,
  validateDocumentInput,
  type DocumentInput,
  type DocumentMetadata,
  type DocumentType,
  type DomainError,
  type Id,
} from '@resiva/domain';
import { Button, Card, DateField, Input, Label, Select } from '@resiva/ui';
import { useApp } from '../../app/AppContext';
import { fieldErrorsFrom, focusFirstError, type FieldErrors } from '../../lib/issues';
import { runSave } from '../../lib/save';
import { useDisplayDate } from '../../lib/useLanguage';
import { DeleteRecordDialog, FormButtons, FormDialog, RowActions } from './RecordParts';

/** "证件"分组（functional-spec WF5）：只存类型、到期日和昵称，不收证件号。 */
const FIELD_IDS: Array<[string, string]> = [
  ['expiryDate', 'document-form-expiry'],
  ['nickname', 'document-form-nickname'],
];

function useDocumentLabel() {
  const { t } = useTranslation();
  return (document: DocumentMetadata) =>
    document.nickname
      ? t('documents.labelWithNickname', {
          type: t(`documents.types.${document.documentType}`),
          nickname: document.nickname,
        })
      : t(`documents.types.${document.documentType}`);
}

export function DocumentForm({
  profileId,
  editing,
  onDone,
}: {
  profileId: Id;
  editing: DocumentMetadata | null;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const [documentType, setDocumentType] = React.useState<DocumentType>(
    editing?.documentType ?? 'pr-card',
  );
  const [expiryDate, setExpiryDate] = React.useState(editing?.expiryDate ?? '');
  const [nickname, setNickname] = React.useState(editing?.nickname ?? '');
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const [failed, setFailed] = React.useState(false);

  function showErrors(error: DomainError) {
    const next = fieldErrorsFrom(t, error);
    setErrors(next);
    focusFirstError(FIELD_IDS, next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFailed(false);
    setErrors({});
    const input: DocumentInput = {
      ...(editing ? { id: editing.id } : {}),
      profileId,
      documentType,
      expiryDate,
      ...(nickname ? { nickname } : {}),
    };
    const checked = validateDocumentInput(input, today());
    if (!checked.ok) return showErrors(checked.error);
    const outcome = await runSave(() => services.facts.saveDocument(input));
    if (outcome.kind === 'invalid') return showErrors(outcome.error);
    if (outcome.kind === 'failed') return setFailed(true);
    onDone();
  }

  return (
    <form className="grid gap-4" noValidate onSubmit={submit} data-testid="document-form">
      <p className="text-sm" data-testid="document-form-no-numbers">
        {t('documents.noNumbers')}
      </p>
      {failed ? (
        <p role="alert" className="text-destructive">
          {t('errors.saveFailed')}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="document-form-type">{t('documents.type')}</Label>
        <Select
          id="document-form-type"
          value={documentType}
          data-testid="document-form-type-select"
          onChange={(event) => setDocumentType(event.target.value as DocumentType)}
        >
          {DOCUMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`documents.types.${type}`)}
            </option>
          ))}
        </Select>
      </div>
      <DateField
        id="document-form-expiry"
        label={t('documents.expiryDate')}
        value={expiryDate}
        onChange={setExpiryDate}
        testId="document-form-expiry"
        error={errors.expiryDate}
        required
      />
      <div className="grid gap-1.5">
        <Label htmlFor="document-form-nickname">{t('documents.nickname')}</Label>
        <Input
          id="document-form-nickname"
          value={nickname}
          autoComplete="off"
          aria-invalid={errors.nickname ? true : undefined}
          data-testid="document-form-nickname-input"
          onChange={(event) => setNickname(event.target.value)}
        />
        <p className="text-sm text-muted-foreground">{t('documents.nicknameHint')}</p>
        {errors.nickname ? (
          <p className="text-sm text-destructive" data-testid="document-form-nickname-error">
            {errors.nickname}
          </p>
        ) : null}
      </div>
      <FormButtons testPrefix="document-form" />
    </form>
  );
}

export function DocumentsSection({
  profileId,
  documents,
}: {
  profileId: Id;
  documents: ReadonlyArray<DocumentMetadata>;
}) {
  const { t } = useTranslation();
  const { services, today } = useApp();
  const date = useDisplayDate();
  const label = useDocumentLabel();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<DocumentMetadata | null>(null);
  const [deleting, setDeleting] = React.useState<DocumentMetadata | null>(null);
  const [announce, setAnnounce] = React.useState('');
  const sorted = [...documents].sort((a, b) => compareIsoDate(a.expiryDate, b.expiryDate));
  return (
    <div className="grid gap-3" data-testid="documents-section">
      <p className="text-sm text-muted-foreground" data-testid="documents-plain-storage">
        {t('documents.plainStorage')}
      </p>
      <p className="text-sm" data-testid="documents-no-numbers">
        {t('documents.noNumbers')}
      </p>
      <Button
        variant="outline"
        className="justify-self-start"
        data-testid="document-add-button"
        onClick={() => {
          setEditing(null);
          setFormOpen(true);
        }}
      >
        <Plus aria-hidden="true" />
        {t('documents.add')}
      </Button>
      <p className="sr-only" role="status">
        {announce}
      </p>
      {documents.length === 0 ? <p data-testid="document-empty">{t('documents.none')}</p> : null}
      <ul className="grid gap-2" data-testid="document-list">
        {sorted.map((document) => (
          <li key={document.id} data-testid="document-list-item">
            <Card className="flex items-center justify-between gap-2 p-3">
              <div className="grid gap-0.5">
                <p className="font-medium">{label(document)}</p>
                <p className="text-sm text-muted-foreground">
                  {t('documents.expires', { date: date(document.expiryDate) })}
                </p>
                {compareIsoDate(document.expiryDate, today()) < 0 ? (
                  <p
                    className="flex items-center gap-1 text-sm font-medium text-destructive"
                    data-testid="document-expired-badge"
                  >
                    <CircleAlert className="h-4 w-4" aria-hidden="true" />
                    {t('documents.expired')}
                  </p>
                ) : null}
              </div>
              <RowActions
                testPrefix="document"
                editLabel={t('documents.editAria', { label: label(document) })}
                deleteLabel={t('documents.deleteAria', { label: label(document) })}
                onEdit={() => {
                  setEditing(document);
                  setFormOpen(true);
                }}
                onDelete={() => setDeleting(document)}
              />
            </Card>
          </li>
        ))}
      </ul>
      <FormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        title={editing ? t('documents.editTitle') : t('documents.addTitle')}
        description={t('documents.noNumbers')}
        testId="document-form-dialog"
      >
        <DocumentForm
          profileId={profileId}
          editing={editing}
          onDone={() => {
            setFormOpen(false);
            setAnnounce(t('detail.saved'));
          }}
        />
      </FormDialog>
      <DeleteRecordDialog
        open={deleting !== null}
        title={t('documents.deleteConfirmTitle')}
        body={deleting ? t('documents.deleteConfirmBody', { label: label(deleting) }) : ''}
        testPrefix="document"
        onConfirm={() =>
          services.facts.deleteSpecialRecord('document', (deleting as DocumentMetadata).id)
        }
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}
