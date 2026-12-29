import { useTranslation } from 'react-i18next';
import type { IsoDate, PersonProfile } from '@resiva/domain';
import { ApplicationProgressCard } from './ApplicationProgressCard';
import { CitizenshipResultCard } from './CitizenshipResultCard';
import { OasResultCard } from './OasResultCard';
import { PrResultCard } from './PrResultCard';

/** 一个人的结果区：PR 居住义务和入籍居住天数两张卡片，加占满一行的 OAS 参考卡片和申请进度卡片，窄屏纵向排列。 */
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
      {/* OAS 卡片在两列网格下方占满一行（BR4.7）。 */}
      <OasResultCard person={person} evaluationDate={evaluationDate} />
      {/* 申请进度卡片同样占满一行，只在有进行中申请时出现（FR3）。 */}
      <ApplicationProgressCard person={person} />
    </section>
  );
}
