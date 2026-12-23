# U2 u2-household-profiles — 代码总结（Code Summary）

依据：`code-generation-plan.md`（已批准，15 步）、`unit-test-instructions.md`、开发助手三次构建的报告。

## 1. 如何运行

与 U1 相同，在仓库根目录：`npm ci`（Node.js 22）、`npm run dev -w apps/web`、`npm run verify`（格式、lint、类型、测试和覆盖率、漏洞、构建、产物检查、端到端）。本单元的测试命令见 `unit-test-instructions.md`。

## 2. 本单元新增和修改

完整清单见 `source-manifest.json`。

| 层 | 内容 |
|---|---|
| `packages/domain` | `engine/dateRanges.ts`（区间重叠、身份空档、`findArchivedNewParticipants`）；契约新增例外、排除期、证件及其 zod 结构、`DeletePersonSummary`、仓储方法、错误代码 `STATUS_OVERLAP`、`SPECIAL_OVERLAP`、`PERSON_ARCHIVED` |
| `packages/persistence` | 本地数据格式版本 2（三张新表 `ruleExceptions`、`exclusionPeriods`、`documents`，均按 `profileId` 索引；升级函数只把 households 和 settings 的 `schemaVersion` 改为 2）；U2 全部仓储方法；`deletePerson` 在一个事务里删除八张表；V10 加入 `saveTrip` 和 `applyTripChange` |
| `packages/i18n` | U2 全部中英文文案；`formatPeriod` 整句格式化；键一致性测试去掉复数后缀 |
| `apps/web` | 人员详情页六个分组（档案、身份时间线、记录覆盖、特殊情况、证件、管理）；家庭页的归档开关和覆盖状态；总览和切换器只列未归档的人；归档和删除确认框 |
| 契约文档 | `contract-summary.md` 的 C1、C3、C7 已追加新增方法、错误代码、V10 和数据格式版本 2 |

## 3. 回滚说明（Step 7 的实际结果）

在 fake-indexeddb 和 Dexie 4 下，版本 2 的数据库被只登记版本 1 的实例打开时，**不报错，照常打开**；旧实例读得到版本 1 已知表的数据，看不到新表，用版本 2 重新打开后数据仍在。因此：**不做回退到 U1 版本的方案，出问题时改发修复版本。** 这只在 fake-indexeddb 里观察到，没有在真实浏览器中验证。

## 4. U1 审阅三条的处理

- R-01（Major）：编辑人员时不再分两次写入；编辑页去掉"PR 获批日期"字段，身份区间在时间线分组单独保存；新建人员仍用单事务的 `createPersonWithInitialFacts`。
- R-02（Minor）：U1 追溯更正：NFR6.2 应为 Deferred 到 U8；NFR10.2 的目标应为仓库本地 git 配置，而不是 `ci.yml`；NFR2.5 的 Dependabot 部分由产品负责人在 GitHub 网页上开启（D1 之后）。
- R-03（Minor）：新增 `today.test.ts`（5 个）和 `CalculationProvider.test.tsx`（5 个）。

## 5. 测试结果（实际运行）

| 检查 | 结果 |
|---|---|
| `npm run verify` | 退出码 0 |
| Vitest | 24 个文件，253 个测试全部通过 |
| 覆盖率（全项目） | 行 95.81%、语句 93.7%、分支 84.89%、函数 91.81%；门槛 80% |
| 计算层 `packages/domain/src` | 行覆盖率 100%（目标 95%） |
| 端到端 | 22 个通过（两个 Chromium 视口），其中 U2 新增 `household.spec.ts` 3 个用例 × 2 |
| `npm audit`（生产依赖） | 0 个漏洞 |
| 构建和 `check:dist` | 通过，预缓存 15 个文件，无跨域网址 |

## 6. 写了但没有运行的测试

| 测试 | 原因 |
|---|---|
| `firefox-desktop`、`webkit-mobile` | 只在每周跨浏览器工作流运行；GitHub 仓库尚未创建，CI 没有运行过 |

## 7. 与计划的偏离

| 偏离 | 原因 |
|---|---|
| 新增细分代码 `STATUS_OVERLAP`、`SPECIAL_OVERLAP`、`PERSON_ARCHIVED` | 冲突提示可带 `conflictingId`，与 `TRIP_OVERLAP` 一致 |
| `StatusPeriod.certainty` 收紧为 `confirmed` 或 `estimated`，备注上限由 2000 改为 500 | 与功能设计一致 |
| `deleteSpecialRecord` 的 `kind` 取值为 `rule-exception`、`exclusion-period`、`document` | 契约示例写法不同，已在契约文档更正 |
| 出行列表没有加"已归档"标记 | 当前人员永远未归档，出行列表里没有名字可标；留给 U3 的共享出行列表 |
| 档案分组没有颜色选择器 | 契约只定义 6 种颜色，没有计划里"8 种"的来源 |
| 档案分组加了出生日期、国籍、备注三个字段 | `updatePerson` 会覆盖它们，不加会在保存时被清空 |
| 新建人员页只显示"档案"分组 | 与 U1 行为一致 |
| 人员详情页的 360 px 触摸目标大小（NFR5.2）没有单独断言 | 端到端在 360 px 视口运行并做 axe 扫描，但没有量 44×44 px；追溯标为 Deferred 到 U8 |
| 开发助手误用了一次 `sed -i` | 模式没匹配，文件没被改动，之后都用文件工具 |

## 8. 没有做的

- AC2.8.1（排除期在入籍计算中扣除）：U4。
- NFR6.6、NFR6.7 的数值实测：U8；NFR6.7 的结构（按索引批量查询）已实现。
- 不提交、不推送；GitHub 仓库 `Shongsu/resiva-app` 仍未创建（D1）。
