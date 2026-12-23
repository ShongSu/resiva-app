import { useTranslation } from 'react-i18next';
import { Label, Select } from '@resiva/ui';
import { useApp, useCurrentPerson } from '../../app/AppContext';

/**
 * 人员切换器（frontend-components 2）：下拉列出全部人员，旁边是当前人员的颜色圆点；
 * 切换后整页换成所选人员，并读出"正在查看 某某"。原生下拉框只用键盘也能操作。
 */
export function PersonSwitcher({ id }: { id: string }) {
  const { t } = useTranslation();
  const { people, setCurrentPersonId } = useApp();
  const current = useCurrentPerson();
  if (!current) return null;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{t('overview.personSwitcher')}</Label>
      <div className="flex items-center gap-2">
        <span
          className="h-4 w-4 shrink-0 rounded-full"
          style={{ backgroundColor: current.displayColor }}
          aria-hidden="true"
          data-testid="person-switcher-color"
        />
        <div className="flex-1">
          <Select
            id={id}
            value={current.id}
            data-testid="person-switcher-select"
            onChange={(event) => setCurrentPersonId(event.target.value)}
          >
            {people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.nickname}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="person-switcher-announcement">
        {t('overview.viewing', { name: current.nickname })}
      </p>
    </div>
  );
}
