import { useTranslation } from 'react-i18next';
import type { BackupProblem } from '@resiva/domain';

/**
 * 检查没通过时的问题列表：表名、第几条、字段、原因（最多 20 条，另报总数）。
 * 问题里不含字段值；字段名取自结构，不是用户的文字。只用 React 文本节点。
 */
export function RestoreProblems({
  problems,
  problemCount,
}: {
  problems: ReadonlyArray<BackupProblem>;
  problemCount: number;
}) {
  const { t } = useTranslation();
  return (
    <section className="grid gap-1" data-testid="restore-problems">
      <h4 className="font-semibold">
        {t('backup.restore.problemsTitle', { count: problemCount })}
      </h4>
      <ul className="grid list-disc gap-1 pl-5 text-sm">
        {problems.map((problem, position) => {
          const values = {
            table: t(`backup.table.${problem.table}`),
            number: problem.index + 1,
            field: problem.field,
            reason: t(`backup.problem.${problem.code}`),
          };
          return (
            <li key={`${problem.table}-${problem.index}-${problem.field}-${position}`}>
              {problem.field === '*'
                ? t('backup.restore.problemItemNoField', values)
                : t('backup.restore.problemItem', values)}
            </li>
          );
        })}
      </ul>
      {problemCount > problems.length ? (
        <p className="text-sm text-muted-foreground">
          {t('backup.restore.problemsShown', { shown: problems.length })}
        </p>
      ) : null}
    </section>
  );
}
