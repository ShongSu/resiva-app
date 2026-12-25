import { useTranslation } from 'react-i18next';
import { listRuleDefinitions, PR_RULE_ID } from '@resiva/domain';
import { OfficialLink } from '../../components/OfficialLink';
import { useDisplayDate } from '../../lib/useLanguage';

/**
 * 设置里的"规则来源"（AC8.4.2）：每条规则的名称、版本、核对日期、边界规则状态，
 * 以及官方来源链接（只经 `OfficialLink`，网址来自规则定义，不手写）。
 */
export function RuleSourcesSection() {
  const { t } = useTranslation();
  const display = useDisplayDate();
  const definitions = listRuleDefinitions();
  return (
    <section
      className="grid min-w-0 gap-3"
      aria-labelledby="rule-sources-title"
      data-testid="rule-sources-section"
    >
      <h2 id="rule-sources-title" className="text-lg font-semibold">
        {t('settings.ruleSources.title')}
      </h2>
      <p>{t('settings.ruleSources.description')}</p>
      <ul className="grid min-w-0 gap-4">
        {definitions.map((definition) => {
          const kind = definition.ruleId === PR_RULE_ID ? 'pr' : 'citizenship';
          const name = t(`result.cardTitle.${kind}`);
          const reviewed = t('settings.ruleSources.sourceReviewed', {
            date: display(definition.reviewedOn),
          });
          return (
            <li
              key={definition.ruleId}
              className="grid min-w-0 gap-1 rounded-lg border border-border p-4"
              data-testid={`rule-source-${definition.ruleId}`}
            >
              <h3 className="break-words font-semibold">{name}</h3>
              <p className="break-words text-sm" data-testid="rule-source-version">
                {t('settings.ruleSources.version', { version: definition.version })}
              </p>
              <p className="break-words text-sm" data-testid="rule-source-reviewed-on">
                {t('settings.ruleSources.reviewedOn', {
                  date: display(definition.reviewedOn),
                })}
              </p>
              <p className="break-words text-sm font-medium" data-testid="rule-source-boundary">
                {definition.boundaryStatus === 'verified'
                  ? t('settings.ruleSources.boundaryVerified')
                  : t('settings.ruleSources.boundaryPending')}
              </p>
              <p className="text-sm font-medium">{t('settings.ruleSources.officialSources')}</p>
              <ul className="grid min-w-0 gap-0">
                {definition.sourceLinks.map((url, index) => (
                  <li key={url} className="min-w-0">
                    <OfficialLink
                      url={url}
                      label={new URL(url).hostname}
                      testId={`rule-source-${definition.ruleId}-link-${index}`}
                    />
                    <span className="break-words text-sm text-muted-foreground">{reviewed}</span>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
