# U3 u3-travel-ledger — 代码总结（Code Summary）

依据：`code-generation-plan.md`（已批准，14 步）、`unit-test-instructions.md`、开发助手四次构建的报告。

## 1. 如何运行

与 U1、U2 相同，在仓库根目录：`npm ci`（Node.js 22）、`npm run dev -w apps/web`、`npm run verify`（格式、lint、类型、测试和覆盖率、漏洞、构建、产物检查、端到端）。本单元的测试命令见 `unit-test-instructions.md`。

## 2. 本单元新增和修改

完整清单见 `source-manifest.json`。

| 层 | 内容 |
|---|---|
| `packages/domain` | `engine/tripPlan.ts`：`computeOriginalShared`、`computeTripBasis`、`planTripChange`（预览和写入共用）、`toTripChangePreview`、`findTripParticipantIssues`；`contracts/countries.ts`（249 个国家代码）；契约：`TripChange` 三种形状并带 `basis`、`TripDateRange`、`TripChangePreview`、`TripFilter`、`TripListItem`、参与人 `returnDate` 可为 `null`、细分代码 `DUPLICATE`、`STALE`；`validateTripInput` 放开人数限制并加入 V7、V8 |
| `packages/persistence` | `saveTrip`（多人、进行中）、`previewTripChange`、`applyTripChange`（先校验后写入、`basis` 检查、删除最后一人时删除出行）、`listTrips`（批量取数、`matchedParticipationIds`）；`defaultNow` 已删除，`today` 和 `now` 由调用方注入 |
| `packages/i18n` | U3 全部中英文文案；`formatCountryName`、`sortCountryCodes`；证件名整句插值（U2 审阅 Minor） |
| `packages/ui` | `DialogContent` 的 `dismissible`；`DateField` 的 `disabled` |
| `apps/web` | 出行页三个标签；"实际"标签的表格和卡片（`useMediaQuery`）、筛选、搜索；添加和编辑表单（单独日期、国家多选）；"改谁"、预览、删除对话框 |
| 配置 | `eslint.config.js`：禁止直接读系统时间的规则扩展到 `packages/persistence/src`；`vitest.config.ts`：`packages/domain/src/**` 的 95% 行覆盖门槛 |
| 契约文档 | `contract-summary.md` 的 C1、C3 追加"U3 写回" |

## 3. 测试结果（实际运行）

| 检查 | 结果 |
|---|---|
| `npm run verify` | 退出码 0 |
| Vitest | 29 个文件，373 个测试全部通过（U3 新增约 120 个） |
| 覆盖率（全项目） | 行 95.56%；门槛：全局 80%，`packages/domain/src` 95%（实际 100%） |
| 端到端 | 28 个通过（两个 Chromium 视口），其中 U3 新增 `trips.spec.ts` 3 个用例 × 2 |
| 触摸目标 | 端到端在 360 px 和 1280 px 下断言所有控件不小于 44×44 px（复选框和单选框量标签） |

## 4. 写了但没有运行的测试

| 测试 | 原因 |
|---|---|
| `firefox-desktop`、`webkit-mobile` | 只在每周跨浏览器工作流运行；GitHub 仓库尚未创建，CI 没有运行过 |
| T32（保存失败后重新打开应用核对） | 界面层的失败保存用模拟，没有重新打开应用；这条由存储层测试（`trips-u3.test.ts`，重新打开数据库连接核对）覆盖 |

## 5. 与计划的偏离

| 偏离 | 原因 |
|---|---|
| 契约类型叫 `TripDateRange`，不叫 `TripDates` | `TripDates` 已被 `engine/overlap.ts` 导出 |
| `planTripChange` 多返回 `nextCommon`、`nextParticipants`，STALE 检查放进 plan | 供存储层写入用；预览和确认共用同一份 `issues` |
| 写入时拒绝同一个人在参与人里出现两次（`DUPLICATE`） | 规格没写这条，是开发时加的保护 |
| "改谁"对话框在点"编辑"之后、表单打开之前弹出 | 这样"只改这一个人"才能让同行人名单和共同内容在表单里只读；`trips.sharedReadOnly` 的措辞改成"开始编辑时" |
| 单人出行且没有加同行人时，保存直接应用，不弹预览 | 没有其他人受影响；T30（单人出行加同行人）仍先预览 |
| 表单打开时焦点在"离开日期"，不在第一个同行人复选框上 | 沿用 U1 的表单行为 |
| 应用改动时，即使没有实际变化也会写入并更新出行的 `updatedAt`，并发出一条 `DataChanged` | 实现简单；计算结果不变，只是多一次缓存失效 |
| 目的和备注的 `TOO_LONG` 按 UTF-16 长度计 | 与读出时的 `TripSchema` 一致 |
| `offline.spec.ts` 的旧断言由完整境外天数"9"改为两个日期 | U3 按设计不再在出行行里显示天数 |
| 证件名的整句模板在英文保留 `(…)`，中文用全角括号 | 两种语言的习惯不同 |
| 测试名称用英文 | 与已有的网页测试一致，只有代码注释用中文 |
| 开发助手没有写代码生成的 diary | 无观察需要记录之外的偏离已由本表和 `memory.md` 记录 |

开发中发现并修好一个真实问题：编辑"所有同行人"时，有单独日期但没动过的人总被当成显式覆盖，预览把他标成"不受影响"而不是"日期已单独设置"；`TripForm.tsx` 的 `buildChange` 现在在这种情况下不传覆盖。

## 5a. 技术栈类要求的实现位置（审阅 Major：追溯表之外的补充说明）

`traceability.json` 只列代码生成阶段的上游编号（引擎生成）。NFR 设计阶段还有六条技术栈要求，实现位置如下：

| 要求 | 实现位置 |
|---|---|
| NFR4.3 | `apps/web/e2e/trips.spec.ts`（axe 扫描）、`TripsFlows.test.tsx`（纯键盘添加和取消删除） |
| NFR10.4 | `packages/domain/src/engine/tripPlan.ts`（规则）、`packages/persistence`（存储和筛选）、`apps/web`（搜索）；边界 lint 规则不变 |
| NFR11.3 | `packages/i18n` 的两套文案和键一致性测试 |
| NFR11.4 | `packages/domain/src/contracts/countries.ts`、`packages/i18n/src/index.ts`（`formatCountryName`、`sortCountryCodes`）、`CountryMultiSelect.tsx` 的"未识别"标签 |
| NFR13.3 | `packages/persistence/src`（注入 `today` 和 `now`）、`eslint.config.js` |
| NFR14.3 | `vitest.config.ts` 的 `packages/domain/src/**` 95% 门槛（实际 100%） |

另外：NFR6.10 的结构部分（批量取数、搜索不读存储）已实现并有存储测试，数值部分在 U8 实测；"一次筛选只调用一次 `listTrips`"没有单独的组件测试，只有存储层的查询次数测试。NFR5.3 的端到端测试断言了触摸目标尺寸，没有断言 360 px 下无横向滚动。

## 5b. 审阅留下的 Minor（未处理，记录）

- 确认时返回 `TRIP_OVERLAP` 或 `PERSON_ARCHIVED`，`TripChangePreviewDialog` 只显示错误代码，没有指出是谁和哪条出行冲突（预览阶段会显示冲突，确认阶段只在并发时才会遇到）。
- `TripScopeDialog` 的读屏描述用了 `trips.participantsHint`，与对话框内容无关。
- `planUpdateAll` 不拒绝 `overrides` 里重复的 `profileId`，后一条覆盖前一条（界面不会产生这种输入）。

## 6. 留给后续单元的说明

- **U7（CSV 导入）**：`saveTrip` 每次调用一个事务，不能逐行调用来做整份文件的"全部成功或全部不写"，也看不到同一文件里各行之间的重叠。U7 的功能设计要提出批量保存（整批校验、一个事务）的新入口，复用 `packages/domain` 里的校验函数和国家代码清单。
- **U8**：NFR6.9、NFR6.10 的数值实测（Chromium、4 倍 CPU 降速、1,500 条参与记录）；列表分页或虚拟滚动（NFR6.13）视实测结果决定；U2 留下的 NFR5.2 触摸目标尺寸。U8 的交付计划要列入这几项。
- **U5**：删除人员时清理计划参与记录；"计划"标签现在显示"即将推出"。
- 契约 C1 已写回；`TripChange` 的旧形状（带 `input`）已删除，其他单元不应再使用。

## 7. 没有做的

- 列表分页和虚拟滚动、性能数值的实测脚本（U8）。
- "日历"标签的内容（后续单元）。
- 不提交、不推送；GitHub 仓库 `Shongsu/resiva-app` 仍未创建（D1）。
