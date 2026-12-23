import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { CircleHelp } from 'lucide-react';
import type { MissingInfo, MissingInfoSection, PersonProfile } from '@resiva/domain';
import { Button } from '@resiva/ui';
import { useDisplayDate } from '../../lib/useLanguage';

/** "去补充"跳到人员详情页的分组；出行页的跳转 U4 不产生（functional-spec 第 6 节）。 */
const SECTION_HASH: Partial<Record<MissingInfoSection, string>> = {
  status: '#section-status',
  coverage: '#section-coverage',
  special: '#section-special',
};

/** 缺失信息清单：每项一句整句，带"去补充"；复杂情况只提示，没有按钮。 */
export function MissingInfoList({
  person,
  items,
}: {
  person: PersonProfile;
  items: ReadonlyArray<MissingInfo>;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const display = useDisplayDate();
  if (items.length === 0) return null;
  return (
    <div className="grid min-w-0 gap-2" data-testid="missing-info">
      <p className="flex items-center gap-2 text-sm font-medium">
        <CircleHelp className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t('result.missing.title')}
      </p>
      <ul className="grid min-w-0 gap-2">
        {items.map((item, index) => {
          const range = item.range
            ? t('common.range', { from: display(item.range.from), to: display(item.range.to) })
            : '';
          const text = t(`result.missing.${item.code}`, { range });
          const hash = SECTION_HASH[item.section];
          const showButton = item.code !== 'COMPLEX_CASE' && hash !== undefined;
          return (
            <li
              key={`${item.code}-${item.range?.from ?? index}`}
              className="grid min-w-0 gap-1"
              data-testid={`missing-item-${item.code}`}
            >
              <span className="min-w-0 break-words text-sm">{text}</span>
              {showButton ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-auto justify-self-start whitespace-normal py-2 text-left"
                  aria-label={t('result.missing.goToAria', {
                    person: person.nickname,
                    item: text,
                  })}
                  data-testid={`missing-go-${item.code}`}
                  onClick={() => navigate({ pathname: `/family/${person.id}`, hash })}
                >
                  {t('result.missing.goTo')}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
