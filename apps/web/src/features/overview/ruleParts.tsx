import {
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

/** 官方链接已移到 components/OfficialLink.tsx；这里重新导出，现有调用点不改。 */
export { OfficialLink } from '../../components/OfficialLink';
