import { useTranslation } from 'react-i18next';
import type { IsoDate, PersonProfile } from '@resiva/domain';
import { CitizenshipResultCard } from './CitizenshipResultCard';
import { PrResultCard } from './PrResultCard';

/** 一个人的结果区：PR 居住义务和入籍居住天数两张卡片，窄屏纵向排列。 */
export function PersonResultSection({
  person,
  evaluationDate,
  knownThrough,
}: {
  person: PersonProfile;
  evaluationDate: IsoDate;
  knownThrough: IsoDate;
}) {
  const { t } = useTranslation();
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-label={t('result.personHeading', { name: person.nickname })}
      data-testid={`person-results-${person.id}`}
    >
      <h2 className="min-w-0 break-words text-xl font-semibold">
        {t('result.personHeading', { name: person.nickname })}
      </h2>
      <div className="grid min-w-0 gap-3 lg:grid-cols-2">
        <PrResultCard person={person} evaluationDate={evaluationDate} knownThrough={knownThrough} />
        <CitizenshipResultCard
          person={person}
          evaluationDate={evaluationDate}
          knownThrough={knownThrough}
        />
      </div>
    </section>
  );
}
