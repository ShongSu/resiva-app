import { ExternalLink } from 'lucide-react';
import {
  isOfficialUrl,
  listRuleDefinitions,
  type RuleDefinition,
  type RuleEvaluation,
  type RuleId,
} from '@resiva/domain';

/** 规则定义随应用打包，模块加载时取一次（离线可用，FR11.2）。 */
const DEFINITIONS: ReadonlyArray<RuleDefinition> = listRuleDefinitions();

export function ruleDefinitionOf(ruleId: RuleId): RuleDefinition | undefined {
  return DEFINITIONS.find((definition) => definition.ruleId === ruleId);
}

/**
 * 卡片和说明面板里是否显示天数：需要确认、暂时无法计算、不适用时都不显示（FR10.3）。
 * 说明面板里的天数不受这个限制，另标"未完成"。
 */
export function numbersVisible(evaluation: RuleEvaluation): boolean {
  return (
    evaluation.counts !== null &&
    evaluation.status !== 'needs-review' &&
    evaluation.status !== 'cannot-calculate' &&
    evaluation.status !== 'not-applicable'
  );
}

/** 官方链接：只渲染白名单里的地址（security-design 6），新窗口打开且不带来源信息。 */
export function OfficialLink({
  url,
  label,
  testId,
}: {
  url: string | undefined;
  label: string;
  testId: string;
}) {
  if (!url || !isOfficialUrl(url)) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      className="inline-flex min-h-11 min-w-0 items-center gap-1 break-words py-2 text-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {label}
      <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
    </a>
  );
}
