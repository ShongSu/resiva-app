# Business Overview

## 业务领域

Resiva 是一个面向加拿大家庭的本地优先、双语 PWA，用来记录每位家庭成员在加拿大的居住事实，并据此给出带说明的参考计算。`package.json` 的描述是 "local-only bilingual PWA for tracking Canadian PR residency days"。

用户记录的事实有：身份区间（`StatusPeriod`）、在加拿大的记录覆盖区间、出行（离境与返回）、特殊记录（规则例外、排除期间）和证件（`DocumentMetadata`，只有类型、到期日和昵称）。

应用据此得出三类参考结果：

- 永久居民居住义务（`evaluatePrResidency`）。
- 入籍所需在加拿大居住天数（`evaluateCitizenshipResidency`）。
- OAS 居住年限参考统计（`evaluateOasResidence`）。它不进规则列表，结果也不存储（见 `oasResidence.ts` 注释中的 ADR-001、ADR-003）。接口见 `api-documentation.md`。

## 产品定位

- 纯前端，没有后端，没有网络 API。数据只存在用户浏览器的 IndexedDB 里。
- 结果是"参考计算"，不是官方结论。词表检查禁止 `eligible`、`qualified`、`guarantee`、`officially` 和中文 `合格`、`保证`、`官方认证`（见 `code-quality-assessment.md`）。
- 界面语言：英文（`en-CA`）与简体中文（`zh-Hans`）。
- 需求来源是仓库内的 PRD（`docs/requirements/resiva-prd-v1.0.md`）。它的第 7 节列了概念实体，没有"申请进度"类实体。

## 主要功能

路径都在 `apps/web/src/features/` 下。

| 功能 | 目录 | 说明 |
|---|---|---|
| 总览 | `overview/` | 每位成员一个结果区（PR、入籍、OAS 三张卡片），加证件提醒、备份提醒、评估日期条 |
| 家庭与人员 | `family/`、`people/` | 人员列表、新建、详情页的六个可折叠分组、归档、删除 |
| 出行 | `trips/` | 录入出行，预览影响后再应用 |
| 规划 | `planner/` | 计划出行场景比较，在 Worker 里计算 |
| 日历 | `calendar/` | 按日显示状态 |
| 导入 | `import/` | CSV 导入出行 |
| 备份与恢复 | `backup/` | 导出、恢复检查、恢复点、数据格式升级 |
| 报告 | `reports/` | 由 `buildReportFacts` 生成事实 |
| 设置、隐私、引导 | `settings/`、`privacy/`、`onboarding/` | 语言、证件提醒天数、隐私说明、首次使用引导 |

组件级细节见 `component-inventory.md`。

## 与 application-timeline 意图相关的业务事实

意图想在应用里记录"申请进度"（按人的申请及其带日期的里程碑），并在总览里提醒。现状里的相关事实如下，代码证据在各自的所属文件里。

- **没有现成的位置**：身份类型 `STATUS_TYPES` 只有 `permanent-resident`、`temporary-visitor`、`temporary-student`、`temporary-worker`、`protected-person`；同一人的身份区间不能重叠（`STATUS_OVERLAP`）。"申请中"不是身份区间，不应放进这张表。依据见 `architecture.md` 的 Key Design Decisions。
- **最接近的现有模式是证件**：按人、带日期、有昵称、详情页有独立分组、总览有提醒区。从契约到界面的完整链路见 `code-structure.md` 的"证件链路"一节。
- **总览提醒的现有规则**：`DocumentReminders` 按真实今天分"已到期"和"即将到期"，范围由 `settings.documentReminderDays`（90、180、365，缺省 180）决定；没有要提醒的项目时整个区域不显示。
- **数据格式**：当前 `SCHEMA_VERSION` 是 4。新增一张表意味着升到 5，备份文件格式随之变化，旧备份和旧恢复点都要能升级。风险见 `code-quality-assessment.md`。
- **结果不应影响现有规则**：身份区间和 `PersonFactsSnapshot` 是三条规则的输入，申请进度现有证据显示不该进入计算。

## 开放业务问题（待上游确认，不是代码事实）

1. 申请类型是固定枚举还是自由文本。
2. 里程碑是固定类型加日期，还是自由标题加日期。
3. 每个申请的里程碑嵌在一行里，还是放第二张子表。
4. "进行中"和"已完成"如何表示。
5. 是否要进 CSV 导入导出或报告。
6. 总览选"全部家人"时，提醒的排序和数量上限。
7. 申请进度文案如何避免"批准"一类像官方结论的措辞。
