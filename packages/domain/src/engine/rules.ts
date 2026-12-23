import { CITIZENSHIP_RULE_ID, type RuleDefinition, type RuleId } from '../contracts';

export const PR_RULE_ID = 'CA_PR_RESIDENCY' as const;
export const PR_RULE_VERSION = '0.2.0';
export const PR_TARGET_DAYS = 730;

export const CITIZENSHIP_RULE_VERSION = '0.1.0';
/** 入籍目标：1,095 天，内部用半天计，即 2,190 个半天。 */
export const CITIZENSHIP_TARGET_DAYS = 1095;
export const CITIZENSHIP_TARGET_HALF_DAYS = CITIZENSHIP_TARGET_DAYS * 2;
/** PR 之前的天数最多算 365 天，即 730 个半天。 */
export const CITIZENSHIP_PRE_PR_CAP_HALF_DAYS = 730;

const PR_STATUS_GUIDANCE_URL =
  'https://www.canada.ca/en/immigration-refugees-citizenship/services/permanent-residents/status.html';

/**
 * PRD 第 15 节所列与 PR 居住义务有关的官方来源（S1、S2、S3、S9）。
 * reviewedOn 取 PRD 记录的核对日期；边界规则仍待核实（boundaryStatus: pending）。
 */
const PR_RESIDENCY_RULE: RuleDefinition = {
  ruleId: PR_RULE_ID,
  jurisdiction: 'CA',
  version: PR_RULE_VERSION,
  sourceLinks: [
    'https://laws-lois.justice.gc.ca/eng/acts/I-2.5/section-28.html',
    'https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/guide-5445-applying-permanent-resident-card-card-first-application-replacement-renewal-change-gender-identifier.html',
    'https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides/imm5444.html',
    PR_STATUS_GUIDANCE_URL,
  ],
  guidanceLinks: { prStatus: PR_STATUS_GUIDANCE_URL },
  reviewedOn: '2026-12-21',
  boundaryStatus: 'pending',
};

/** PRD 第 15 节的 S4（入籍资格页）、S5（实际居住计算器常见问题）、S6（CIT 0407）。 */
const CITIZENSHIP_RULE: RuleDefinition = {
  ruleId: CITIZENSHIP_RULE_ID,
  jurisdiction: 'CA',
  version: CITIZENSHIP_RULE_VERSION,
  sourceLinks: [
    'https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-citizenship/adult-minor/who.html',
    'https://eservices.cic.gc.ca/rescalc/redir.do?redir=faq',
    'https://ircc.canada.ca/english/pdf/kits/citizen/CIT0407E-2.pdf',
  ],
  reviewedOn: '2026-12-22',
  boundaryStatus: 'pending',
};

function copy(definition: RuleDefinition): RuleDefinition {
  return {
    ...definition,
    sourceLinks: [...definition.sourceLinks],
    ...(definition.guidanceLinks ? { guidanceLinks: { ...definition.guidanceLinks } } : {}),
  };
}

/** 契约 C2 listRuleDefinitions：规则定义随应用打包。 */
export function listRuleDefinitions(): RuleDefinition[] {
  return [copy(PR_RESIDENCY_RULE), copy(CITIZENSHIP_RULE)];
}

/** 按规则 id 取来源链接（不再固定取第一条）。 */
export function sourceRefs(ruleId: RuleId): string[] {
  const definition = listRuleDefinitions().find((candidate) => candidate.ruleId === ruleId);
  return definition ? definition.sourceLinks.slice() : [];
}

// 本包只引入 ES2023 库（不含 DOM），URL 在浏览器和 Node 里都是全局对象：这里只声明用到的部分。
declare const URL: new (url: string) => {
  readonly protocol: string;
  readonly username: string;
  readonly password: string;
  readonly port: string;
  readonly hostname: string;
};

/** 官方链接白名单：只在这里维护（security-design 6）。 */
const OFFICIAL_HOSTS = ['canada.ca', 'laws-lois.justice.gc.ca', 'cic.gc.ca'] as const;

/** 是否为内置白名单里的官方链接：https、无用户名密码、无端口、主机名精确或以 ".域名" 结尾。 */
export function isOfficialUrl(url: string): boolean {
  let parsed: InstanceType<typeof URL>;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.username !== '' || parsed.password !== '' || parsed.port !== '') return false;
  const host = parsed.hostname.toLowerCase();
  return OFFICIAL_HOSTS.some((domain) => host === domain || host.endsWith(`.${domain}`));
}
