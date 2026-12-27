# Business Overview

## 业务领域

Resiva 是一个面向加拿大家庭的居住天数记录与规则计算工具。用户记录每位家庭成员的身份区间（身份期间）、在加拿大的记录覆盖区间、出行（离境与返回）和特殊记录，应用据此按规则计算居住天数，并给出带说明的结果。当前内置两条规则：加拿大永久居民居住义务（`CA_PR_RESIDENCY`）和入籍所需在加拿大居住天数（`CA_CITIZENSHIP_PRESENCE`）。

## 产品定位

- 纯前端 PWA，没有后端，没有 HTTP 接口。所有数据只存在用户浏览器的 IndexedDB 中。
- 结果是"参考计算"，不是官方结论。文案禁止使用"有资格""合格""保证"等措辞（见 `code-quality-assessment.md` 的词表检查）。
- 双语界面：英文（`en-CA`）与简体中文（`zh-Hans`）。
- 产品需求来源是仓库内的 PRD（`docs/requirements/resiva-prd-v1.0.md`）。

## 主要功能

| 功能 | 位置 | 说明 |
|---|---|---|
| 总览 | `apps/web/src/features/overview/` | 每位未归档人员显示规则结果卡片，可改评估日期 |
| 家庭与人员 | `features/family/`、`features/people/` | 新建、编辑、归档、删除人员；人员资料含出生日期（选填，仅编辑页可见） |
| 出行 | `features/trips/` | 录入出行并预览变更影响后再应用 |
| 规划 | `features/planner/` | 计划出行场景比较，在 Worker 中计算 |
| 日历 | `features/calendar/` | 按日显示状态 |
| 导入 | `features/import/` | CSV 导入出行 |
| 备份与恢复 | `features/backup/` | 导出、恢复检查、恢复点、数据格式升级 |
| 报告 | `features/reports/` | 由 `buildReportFacts` 生成事实 |
| 设置、隐私、引导 | `features/settings/`、`privacy/`、`onboarding/` | 语言、本地设置、隐私说明、首次使用引导 |

（各功能的组件级细节见 `component-inventory.md`。）

## 本意图相关的业务事实

意图 `oas-residence` 要新增 Old Age Security（OAS）居住天数计算。与此相关的现状如下，细节与证据见 `code-quality-assessment.md` 的"技术债与风险"一节和 `architecture.md`：

- 出生日期字段已存在且当前未被任何计算使用。
- 引擎里"在加拿大"的日分类（`DayClassifier`）可复用，但 `scanWindow` 绑定身份规则，不能直接套用。
- 总览每人目前两张卡片，新增第三张需要改动卡片类型枚举与文案。
- 数据格式版本需从 4 升到 5。

## 开放业务问题（待上游确认，不是代码事实）

1. 18 岁之后的边界是否包含 18 岁生日当天。
2. 2 月 29 日出生者在非闰年的 18 岁生日取 3 月 1 日（`sameDayYearsAfter` 现有约定）是否沿用。
3. 计算窗口是否随 `evaluationDate` 和 `knownThrough` 裁剪（现有两条规则都这样做）。
4. "保守"的含义与 `needs-review` 一类状态的关系。
