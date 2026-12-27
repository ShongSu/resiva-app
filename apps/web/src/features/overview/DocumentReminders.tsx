import * as React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock } from 'lucide-react';
import {
  addDays,
  compareIsoDate,
  daysBetween,
  isStorageFailure,
  type DocumentMetadata,
  type Id,
  type PersonProfile,
} from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { logErrorCode, type ErrorCode } from '../../lib/logErrorCode';
import { useDisplayDate } from '../../lib/useLanguage';
import { useToday } from '../../lib/useToday';

const DEFAULT_REMINDER_DAYS = 180;

type Loaded =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly code: ErrorCode }
  | {
      readonly status: 'ready';
      readonly documents: ReadonlyArray<DocumentMetadata>;
      skipped: number;
    };

/** 提醒的事件种类：证件、人员（含归档）、恢复备份、重置都会改变这个区域。 */
const RELEVANT_KINDS: ReadonlyArray<string> = ['document', 'person', 'restore', 'reset'];

/**
 * 证件区域（functional-spec 第 8 节）：所有未归档的人的证件一次批量读取，
 * 按真实今天（不是计算日期）分成已到期和即将到期；没有要提醒的证件时整个区域不显示。
 */
export function DocumentReminders({
  shown,
}: {
  /** 只提醒这些人的证件；不传时是全部未归档的人。 */
  shown?: ReadonlyArray<PersonProfile>;
} = {}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const { services, people: allActive, settings } = useApp();
  const people = shown ?? allActive;
  const today = useToday();
  const reminderDays = settings.documentReminderDays ?? DEFAULT_REMINDER_DAYS;
  const idsKey = people.map((person) => person.id).join(',');
  const [loaded, setLoaded] = React.useState<Loaded>({ status: 'loading' });
  const loggedSkipped = React.useRef(false);

  React.useEffect(() => {
    let active = true;
    let request = 0;
    const ids: Id[] = idsKey === '' ? [] : idsKey.split(',');
    const load = () => {
      const current = ++request;
      if (ids.length === 0) {
        setLoaded({ status: 'ready', documents: [], skipped: 0 });
        return;
      }
      services.facts.listDocumentsForProfiles(ids).then(
        ({ documents, skipped }) => {
          if (!active || current !== request) return;
          if (skipped > 0 && !loggedSkipped.current) {
            loggedSkipped.current = true;
            logErrorCode('CORRUPT_DATA');
          }
          setLoaded({ status: 'ready', documents, skipped });
        },
        (error: unknown) => {
          if (!active || current !== request) return;
          const code: ErrorCode = isStorageFailure(error) ? error.reason : 'UNKNOWN';
          logErrorCode(code);
          setLoaded({ status: 'error', code });
        },
      );
    };
    load();
    const unsubscribe = services.bus.subscribe((event) => {
      if (RELEVANT_KINDS.includes(event.kind)) load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [services, idsKey]);

  if (loaded.status === 'loading') return null;
  if (loaded.status === 'error') {
    return (
      <p role="alert" className="break-words text-sm" data-testid="reminders-error">
        {t('reminders.loadFailed', { code: loaded.code })}
      </p>
    );
  }

  const nameOf = new Map<Id, PersonProfile>(people.map((person) => [person.id, person]));
  const limit = addDays(today, reminderDays);
  const byExpiry = (a: DocumentMetadata, b: DocumentMetadata) =>
    compareIsoDate(a.expiryDate, b.expiryDate) || a.id.localeCompare(b.id);
  const relevant = loaded.documents.filter((document) => nameOf.has(document.profileId));
  const expired = relevant.filter((d) => compareIsoDate(d.expiryDate, today) < 0).sort(byExpiry);
  const soon = relevant
    .filter(
      (d) => compareIsoDate(d.expiryDate, today) >= 0 && compareIsoDate(d.expiryDate, limit) <= 0,
    )
    .sort(byExpiry);

  if (expired.length === 0 && soon.length === 0 && loaded.skipped === 0) return null;

  function itemText(document: DocumentMetadata, status: string): string {
    const type = t(`documents.types.${document.documentType}`);
    return t('reminders.item', {
      person: nameOf.get(document.profileId)?.nickname ?? '',
      document: document.nickname
        ? t('documents.labelWithNickname', { type, nickname: document.nickname })
        : type,
      date: display(document.expiryDate),
      status,
    });
  }

  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="document-reminders-title"
      data-testid="document-reminders"
    >
      <h2 id="document-reminders-title" className="text-xl font-semibold">
        {t('reminders.title')}
      </h2>
      {expired.length > 0 ? (
        <div className="grid min-w-0 gap-1" data-testid="reminders-expired">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('reminders.stateExpired')}
          </h3>
          <ul className="grid min-w-0 gap-1">
            {expired.map((document) => (
              <li
                key={document.id}
                className="break-words text-sm"
                data-testid={`reminder-${document.id}`}
              >
                {itemText(
                  document,
                  t('reminders.expired', { count: daysBetween(document.expiryDate, today) }),
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {soon.length > 0 ? (
        <div className="grid min-w-0 gap-1" data-testid="reminders-soon">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('reminders.stateSoon')}
          </h3>
          <ul className="grid min-w-0 gap-1">
            {soon.map((document) => {
              const left = daysBetween(today, document.expiryDate);
              return (
                <li
                  key={document.id}
                  className="break-words text-sm"
                  data-testid={`reminder-${document.id}`}
                >
                  {itemText(
                    document,
                    left === 0
                      ? t('reminders.expiresToday')
                      : t('reminders.expiringSoon', { count: left }),
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {loaded.skipped > 0 ? (
        <p className="break-words text-sm" data-testid="reminders-skipped">
          {t('reminders.skipped', { count: loaded.skipped })}
        </p>
      ) : null}
      <p className="break-words text-sm text-muted-foreground">{t('reminders.separateNote')}</p>
    </section>
  );
}
