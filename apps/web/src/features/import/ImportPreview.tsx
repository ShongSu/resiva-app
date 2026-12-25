import * as React from 'react';
import { useTranslation } from 'react-i18next';
import type {
  ImportPreview as ImportPreviewData,
  ImportRowIssue,
  ImportRowReport,
  ImportValidRow,
} from '@resiva/domain';
import { Button } from '@resiva/ui';
import { PerfMark } from '../../lib/PerfMark';
import { PERF_MARKS } from '../../lib/perfMarks';
import { useDisplayDate } from '../../lib/useLanguage';

/** 每块先显示的行数（performance-design 第 5 节）。 */
export const PREVIEW_VISIBLE_ROWS = 50;

/** 用户文件里的文字（昵称）进入文案时不再转义：React 文本节点本身已经安全。 */
const RAW = { interpolation: { escapeValue: false } } as const;

/** 一条行级原因的整句。 */
function useReasonText() {
  const { t } = useTranslation();
  const date = useDisplayDate();
  return (issue: ImportRowIssue, person: string): string => {
    const ref = issue.ref;
    const column = t(`import.column.${issue.column ?? 'person'}`);
    switch (issue.reason) {
      case 'REQUIRED':
      case 'INVALID':
      case 'INVALID_DATE':
      case 'FUTURE_DATE':
      case 'TOO_LONG':
      case 'DUPLICATE':
      case 'MUST_BE_EMPTY':
        return t(`import.reason.${issue.reason}`, { column });
      case 'PERSON_NOT_FOUND':
      case 'PERSON_AMBIGUOUS':
      case 'PERSON_ARCHIVED':
        return t(`import.reason.${issue.reason}`, { person, ...RAW });
      case 'DUPLICATE_ROW':
        return t('import.reason.DUPLICATE_ROW', {
          other: ref?.kind === 'row' ? ref.rowNumber : '',
        });
      case 'DUPLICATE_EXISTING':
      case 'TRIP_OVERLAP': {
        if (ref?.kind !== 'existing') return t('import.reason.TRIP_OVERLAP_UNKNOWN');
        const from = date(ref.departureDate);
        return ref.returnDate === null
          ? t(`import.reason.${issue.reason}_ONGOING`, { from })
          : t(`import.reason.${issue.reason}`, { from, to: date(ref.returnDate) });
      }
      case 'ROW_OVERLAP':
        return ref?.kind === 'row'
          ? t('import.reason.ROW_OVERLAP', { other: ref.rowNumber })
          : t('import.reason.ROW_OVERLAP_UNKNOWN');
      case 'RETURN_BEFORE_DEPARTURE':
        return t('import.reason.RETURN_BEFORE_DEPARTURE');
      case 'STALE':
        return t('import.reason.STALE');
    }
  };
}

function ValidRowLine({ row }: { row: ImportValidRow }) {
  const { t } = useTranslation();
  const date = useDisplayDate();
  return (
    <li data-testid="import-preview-row" data-row={row.rowNumber}>
      {row.returnDate === null
        ? t('import.preview.rowValidOngoing', {
            row: row.rowNumber,
            person: row.person,
            from: date(row.departureDate),
            ...RAW,
          })
        : t('import.preview.rowValid', {
            row: row.rowNumber,
            person: row.person,
            from: date(row.departureDate),
            to: date(row.returnDate),
            ...RAW,
          })}
    </li>
  );
}

function ReportLine({ report }: { report: ImportRowReport }) {
  const { t } = useTranslation();
  const reasonText = useReasonText();
  const reason = report.issues.map((issue) => reasonText(issue, report.person)).join(' ');
  return (
    <li data-testid="import-preview-row" data-row={report.rowNumber}>
      {report.person === ''
        ? t('import.preview.rowError', { row: report.rowNumber, reason, ...RAW })
        : t('import.preview.rowErrorPerson', {
            row: report.rowNumber,
            person: report.person,
            reason,
            ...RAW,
          })}
    </li>
  );
}

type Section =
  | { readonly id: 'valid'; readonly rows: ReadonlyArray<ImportValidRow> }
  | {
      readonly id: 'errors' | 'duplicates' | 'conflicts';
      readonly rows: ReadonlyArray<ImportRowReport>;
    };

/** 一块：标题加数量，先显示前 50 行，"显示全部"后才挂载其余的行。 */
function PreviewSection({ section }: { section: Section }) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = React.useState(false);
  const total = section.rows.length;
  const shownRows = expanded ? section.rows : section.rows.slice(0, PREVIEW_VISIBLE_ROWS);
  const headingId = `import-section-${section.id}-heading`;
  return (
    <section
      className="grid gap-2"
      aria-labelledby={headingId}
      data-testid={`import-section-${section.id}`}
    >
      <h3
        id={headingId}
        className="font-semibold"
        data-testid={`import-section-${section.id}-title`}
      >
        {t(`import.preview.${section.id}`, { count: total })}
      </h3>
      <p className="text-sm text-muted-foreground">{t(`import.preview.${section.id}Help`)}</p>
      {total === 0 ? (
        <p className="text-sm">{t('import.preview.emptySection')}</p>
      ) : (
        <ul className="grid gap-1 text-sm">
          {section.id === 'valid'
            ? (shownRows as ReadonlyArray<ImportValidRow>).map((row) => (
                <ValidRowLine key={row.rowNumber} row={row} />
              ))
            : (shownRows as ReadonlyArray<ImportRowReport>).map((row) => (
                <ReportLine key={row.rowNumber} report={row} />
              ))}
        </ul>
      )}
      {total > PREVIEW_VISIBLE_ROWS ? (
        <div className="grid justify-items-start gap-1">
          {expanded ? null : (
            <p className="text-sm text-muted-foreground">
              {t('import.preview.showingFirst', { shown: PREVIEW_VISIBLE_ROWS })}
            </p>
          )}
          <Button
            variant="outline"
            aria-expanded={expanded}
            data-testid={`import-section-${section.id}-show-all`}
            onClick={() => setExpanded((current) => !current)}
          >
            {t('import.preview.showAll', { count: total })}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

/**
 * 预览（AC3.9.2）：有效、错误、重复、冲突四块；数量放在 aria-live="polite" 区域。
 * 确认按钮写明"导入 N 条有效行"，没有有效行时不可用并说明。
 */
export function ImportPreview({
  preview,
  stale,
  saveFailed,
  onConfirm,
  onCancel,
}: {
  preview: ImportPreviewData;
  stale: boolean;
  saveFailed: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const skipped = preview.totalRows - preview.validRowCount;
  return (
    <div className="grid gap-4" data-testid="import-preview">
      <PerfMark name={PERF_MARKS.importPreviewReady} />
      <div aria-live="polite" className="grid gap-1" data-testid="import-status">
        <h3 className="font-semibold">{t('import.preview.title')}</h3>
        <p>{t('import.preview.totalRows', { count: preview.totalRows })}</p>
        <p data-testid="import-ready">
          {t('import.preview.ready', { count: preview.validRowCount, skipped })}
        </p>
        <p data-testid="import-trip-count">
          {t('import.preview.trips', {
            count: preview.tripCount,
            shared: preview.sharedTripCount,
          })}
        </p>
      </div>
      {stale ? (
        <p role="status" className="text-sm" data-testid="import-stale">
          {t('import.preview.stale')}
        </p>
      ) : null}
      <PreviewSection section={{ id: 'valid', rows: preview.valid }} />
      <PreviewSection section={{ id: 'errors', rows: preview.errors }} />
      <PreviewSection section={{ id: 'duplicates', rows: preview.duplicates }} />
      <PreviewSection section={{ id: 'conflicts', rows: preview.conflicts }} />
      {saveFailed ? (
        <p role="alert" className="text-destructive" data-testid="import-save-failed">
          {t('import.saveFailed')}
        </p>
      ) : null}
      {preview.validRowCount === 0 ? (
        <p data-testid="import-no-valid-rows">{t('import.preview.noValidRows')}</p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" data-testid="import-cancel-button" onClick={onCancel}>
          {t('import.preview.cancel')}
        </Button>
        <Button
          disabled={preview.validRowCount === 0}
          data-testid="import-confirm-button"
          onClick={onConfirm}
        >
          {t('import.preview.confirm', { count: preview.validRowCount })}
        </Button>
      </div>
    </div>
  );
}
