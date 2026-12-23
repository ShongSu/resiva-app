import { useTranslation } from 'react-i18next';
import { PR_RULE_ID, type IsoDate, type PersonProfile } from '@resiva/domain';
import { usePrEvaluation } from '../../app/CalculationProvider';
import { useDisplayDate } from '../../lib/useLanguage';
import { RuleResultCard } from './RuleResultCard';
import { OfficialLink, ruleDefinitionOf } from './ruleParts';

/** PR 居住义务卡片（functional-spec 第 5 节）。 */
export function PrResultCard({
  person,
  evaluationDate,
  knownThrough,
}: {
  person: PersonProfile;
  evaluationDate: IsoDate;
  knownThrough: IsoDate;
}) {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const state = usePrEvaluation(person.id, evaluationDate);
  const guidance = ruleDefinitionOf(PR_RULE_ID)?.guidanceLinks?.prStatus;
  return (
    <RuleResultCard
      kind="pr"
      person={person}
      evaluationDate={evaluationDate}
      knownThrough={knownThrough}
      state={state}
      extras={({ evaluation, format }) => {
        // "若例外成立"：只在有可加的日子时显示，主结果不变（需要确认等状态时本块不会渲染）。
        const credited = evaluation.conditionalWithExceptions?.creditedDays ?? 0;
        if (credited <= 0 || !evaluation.counts) return null;
        return (
          <p className="break-words text-sm" data-testid="conditional-line">
            {t('result.exceptionLine', {
              days: format(evaluation.counts.confirmedDays + credited),
            })}
          </p>
        );
      }}
      notes={(evaluation) => (
        <>
          {evaluation.status === 'below-target' ? (
            <div className="grid min-w-0 gap-1" data-testid="pr-low-target-note">
              <p className="break-words text-sm">{t('result.notLost')}</p>
              <OfficialLink
                url={guidance}
                label={t('result.prGuidanceLink')}
                testId="pr-guidance-link"
              />
            </div>
          ) : null}
          {evaluation.status === 'first-five-years-achievable' ||
          evaluation.status === 'first-five-years-at-risk' ? (
            <div className="grid min-w-0 gap-1" data-testid="pr-first-five-years-note">
              {evaluation.explanation.firstFiveYearsEnd ? (
                <p className="break-words text-sm">
                  {t('result.firstFiveYearsEnd', {
                    date: display(evaluation.explanation.firstFiveYearsEnd),
                  })}
                </p>
              ) : null}
              {evaluation.explanation.assumptions.includes('FUTURE_IN_CANADA') ? (
                <p className="break-words text-sm">{t('result.assumeInCanada')}</p>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    />
  );
}
