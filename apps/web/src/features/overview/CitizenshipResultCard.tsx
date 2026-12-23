import { useTranslation } from 'react-i18next';
import type { IsoDate, PersonProfile } from '@resiva/domain';
import { useApp } from '../../app/AppContext';
import { useCitizenshipEvaluation } from '../../app/CalculationProvider';
import { suggestedCitizenshipDays } from '../../lib/safetyMargin';
import { RuleResultCard } from './RuleResultCard';

/** 入籍居住天数卡片（functional-spec 第 4 节）：PR 期间和 PR 之前分开，另有安全余量一行。 */
export function CitizenshipResultCard({
  person,
  evaluationDate,
  knownThrough,
}: {
  person: PersonProfile;
  evaluationDate: IsoDate;
  knownThrough: IsoDate;
}) {
  const { t } = useTranslation();
  const { settings } = useApp();
  const state = useCitizenshipEvaluation(person.id, evaluationDate);
  const margin = settings.citizenshipSafetyMarginDays;
  return (
    <RuleResultCard
      kind="citizenship"
      person={person}
      evaluationDate={evaluationDate}
      knownThrough={knownThrough}
      state={state}
      extras={({ evaluation, format }) => {
        const counts = evaluation.counts;
        if (!counts) return null;
        const split = counts.citizenship;
        const target = format(counts.targetDays);
        return (
          <>
            {split ? (
              <p className="break-words text-sm" data-testid="citizenship-split">
                {t('result.citizenshipSplit', {
                  pr: format(split.prHalfDays / 2),
                  pre: format(split.preprHalfDays / 2),
                })}
              </p>
            ) : null}
            <p className="break-words text-sm" data-testid="citizenship-margin">
              {margin === 0
                ? t('result.marginZero', { target })
                : t('result.margin', {
                    target,
                    margin: format(margin),
                    suggested: format(suggestedCitizenshipDays(counts, margin)),
                  })}
            </p>
          </>
        );
      }}
    />
  );
}
