## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明没有给出 `Date for this review:` 一行，未填写
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 3 节 `basis` 与 `STALE`；logical-components.md > 契约结构一行 | `STALE` 和 `basis` 是新增内容，但设计没有说明怎样写回契约和功能规格。现状：`packages/domain/src/contracts/common.ts` 的 `ISSUE_CODES` 没有 `DUPLICATE` 和 `STALE`；`functional-spec.md` 第 40 行写明"只新增一个细分代码 `DUPLICATE`"；第 125 至 144 行的 `TripChange` 拆分形状没有 `basis` 字段；第 144 行的写回清单也没有 `basis` 和 `STALE`。设计只说"`TripChange` 带着它"，没有给出 update 和 delete 两种形状里 `basis` 的类型和位置。设计也没有说 `STALE` 作为 `Issue` 返回时 `path` 填什么（`Issue.path` 是必填）。如果出行已被另一个窗口删除，返回 `NOT_FOUND` 还是 `STALE` 也没有定。 | 在 security-design.md 里列出写回清单：`contract-summary.md` C1 的 `TripChange`（update 和 delete 都加 `basis: string`）、`ISSUE_CODES` 加 `STALE`、`functional-spec.md` 第 40 行和第 144 行的清单。写明 `STALE` 的 `Issue.path`（例如 `['basis']`），并定出"出行已被删除"一律返回 `NOT_FOUND`，还是返回 `STALE`。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 2 节 "抛出内部的回滚信号"；performance-design.md > 第 4 节 | "回滚信号"的做法与现有代码冲突，两处文字还互相矛盾。`householdFactsRepository.ts` 的 `write()` 用 `guardStorage` 包住事务，`guardStorage` 会把任何抛出的错误换成 `StorageFailure`。所以抛出的信号会变成 `StorageFailure`，而设计要求"方法返回 `Result` 错误（不是 `StorageFailure`）"。反过来，现有做法是事务体里校验失败时直接 `return err(...)`，Dexie 此时会提交事务，只因为失败发生在写入之前才不留半途数据。设计第 2 节既说"先校验所有参与人再写入"，又说"校验失败抛出回滚信号"，没有说明哪一种才是实际机制，也没有说明哪一类失败需要真正回滚。 | 二选一并写清楚。要么沿用"全部校验在第一次写入之前完成，失败直接 `return err`，不抛信号"，并说明只有写入阶段的意外错误才抛出并回滚（T3、T18）；要么写明自定义信号类，以及 `write()` 怎样识别它、转成 `Result`、不发 `DataChanged`。两种做法都要写明 `previewTripChange` 使用的只读事务。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 6 节 "沿用 `packages/ui` 的 Dialog（删除、提交进行中时 Esc 和关闭键禁用）"；security-design.md > 第 1 节 | 这条"复用"声明与 `packages/ui/src/components/dialog.tsx` 不符。现有 Dialog 只是 Radix Root 加 `DialogContent`。它没有任何"提交中禁止关闭"的机制：`DialogContent` 里内置的关闭按钮 `DialogPrimitive.Close` 始终可点，且没有 `disabled` 属性可传；没有 `onEscapeKeyDown`、`onInteractOutside` 的封装；点遮罩也会关闭。`apps/web` 中没有任何地方实现过这种行为。设计把它说成现成能力，`logical-components.md` 却没有列 `packages/ui` 的任何改动。"提交中不能中途关闭"是 NFR3.6、NFR8.4 的防护点（防重复提交和中途关闭），所以不能漏。 | 在 logical-components.md 增加 `packages/ui` Dialog 的改动：增加 `dismissible`（或 `busy`）属性，为 `true` 时对 `onEscapeKeyDown`、`onPointerDownOutside`、`onInteractOutside` 调用 `preventDefault`，并禁用内置关闭按钮。在设计里加对应的组件测试（提交中按 Esc、点遮罩、点关闭键都不关闭）。 | Resolved (reviewer) |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/traceability.json > upstream_ids 和 coverage | traceability 漏掉了设计正文已经处理的六个上游 ID：`NFR4.3`（performance-design 第 6 节）、`NFR10.4`、`NFR13.3`、`NFR14.3`（第 8 节）、`NFR11.3`、`NFR11.4`（第 7 节）。它们都是 `tech-stack-decisions.md` 里的要求，但 `upstream_ids` 和 `coverage` 里都没有。另外两处状态不诚实：`NFR6.9` 标 `OK`，而设计只做结构、数值要到 U8 才能测出（应与 `NFR6.13` 一样标 `Deferred` 并写明 U8，或在目标里说明"结构在 U3、数值在 U8"）；`NFR5.2` 标 `N/A`，目标文字却写"已推迟到 U8"，这是 `Deferred`。 | 把这六个 ID 加进 `upstream_ids` 和 `coverage`，状态 `OK`，目标指向对应章节。把 `NFR5.2` 改为 `Deferred`（目标 `u8-release`）。给 `NFR6.9` 的目标写清"U3 只保证结构，数值在 U8 实测"，或改成 `Deferred`。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 2 节 "用 CSS 媒体查询切换……用 `window.matchMedia` 选择渲染" | 同一段里两种机制并存：说"用 CSS 媒体查询切换"，又说用 `matchMedia` 决定只渲染一份。两者不能同时成立（CSS 切换必须渲染两份）。`apps/web` 现有代码没有用过 `matchMedia`，jsdom 也没有它的实现，设计没有说明组件测试怎样在表格和卡片两种形态下运行（需要测试用的 `matchMedia` 模拟和一个测试辅助函数）。首屏第一次渲染的取值也没有说明。 | 删掉"CSS 媒体查询"一句，保留 `matchMedia`。写明一个 `useMediaQuery` 钩子：首次渲染就同步读取 `matchMedia`，订阅 `change` 事件，并在 `apps/web` 测试的 setup 里提供可切换的模拟。说明 360 px 和 1280 px 两种形态由 Playwright 覆盖，jsdom 组件测试用模拟切换。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 8 节 NFR13.3 | "不再留 `defaultNow` 例外"的范围不完整。`defaultNow` 目前还被 `packages/persistence/src/db.ts` 的 `openDatabase`（`ensureHousehold` 用）、`settingsRepository.ts` 和 `householdFactsRepository.ts` 使用。`main.tsx` 里 `openDatabase({ onVersionChange })` 并没有传 `now`。`packages/persistence/test/helpers.ts` 和 `infrastructure.test.ts` 也直接调用 `openDatabase({ name })`，依赖默认值。设计只提到仓储和 `main.tsx`，没有说 `openDatabase`、设置仓储和这些测试怎么改，如果照做，lint 会在这些位置报错，现有测试会因为没有 `now` 而失败。另外设计写的是"仓储构造函数接收"，实际接收方式是 `deps` 对象。 | 在设计里列出需要改的位置：`openDatabase` 的 `now` 改为必填（或保留默认时钟并只对这一处加有说明的 lint 例外）、`settingsRepository`、`main.tsx` 同时给 `openDatabase` 和 `createStorageServices` 传 `now`、persistence 测试辅助函数补上 `now`。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 3 节 `basis` 指纹 | `basis` 靠出行的 `updatedAt` 反映目的、备注、目的地的变化，而 NFR13.3 要求测试传入固定时钟。如果测试用一个恒定的 `now()`，另一个连接只改目的或备注时，`updatedAt` 不变，指纹也不变，"预览后另一个连接改动，被 `STALE` 拒绝"的测试会漏判（现有测试辅助函数的 `now` 每次递增，所以目前不会暴露）。指纹的字段拼接也没有规定分隔方式。 | 要么在指纹里直接包含 `purpose`、`notes`、`destinations`，要么规定测试时钟必须每次调用递增，并在设计里写明。规定固定的分隔符（例如 JSON 数组序列化），避免字段边界歧义。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 1 节 查询次数测试 | "用查询计数器断言批量查询次数不超过固定值"没有说明计数器怎么实现（fake-indexeddb 没有内置计数）。步骤 3 里 `bulkGet` 对已被删除、不存在的出行会返回 `undefined`，设计没有说明怎样处理；`planTripChange` 的 `context` 类型（其他出行的形状、是否排除本出行）也没有定义。 | 写明计数方式（例如对 `db.trips`、`db.tripParticipations` 的方法做 spy 并只统计读取调用），说明孤立参与记录的处理（跳过并只用 `logErrorCode`），并在 logical-components.md 里给出 `context` 的字段列表。 | Resolved (reviewer) |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/security-design.md > 第 3 节 `basis` | `basis` 只写"简单拼接"，没有规定字段之间的分隔方式。备注和目的是自由文本，直接拼接时不同的内容可能得到同一个字符串（例如目的以 `a` 结尾而备注以 `b` 开头，与目的以 `ab` 结尾的情况），会让 `STALE` 漏判。出行的 `updatedAt` 仍然会变化，所以实际风险很小 | 规定用 `JSON.stringify` 对字段数组序列化（或等价的带长度前缀的拼接），并在 `computeTripBasis` 的单元测试里加一个字段边界碰撞的用例 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 8 节 NFR13.3 | 需要改为显式传入 `now` 的 `openDatabase` 调用点没有列全。`packages/persistence/test/householdFacts.test.ts`、`packages/persistence/test/migrations.test.ts` 和 `apps/web/src/test/appHarness.tsx` 也调用 `openDatabase`，设计只列了 `helpers.ts` 和 `infrastructure.test.ts`。另外设计写"仓储构造函数接收"，实际是 `deps` 对象里的 `today`、`now` | 把这三个文件加入改动清单，或写成"全部 `openDatabase` 的调用点（以 grep 结果为准）"；把"构造函数"改为 `deps` 对象 | New |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/logical-components.md > 对话框基础组件 一行；performance-design.md > 第 6 节 | 现有 `dialog.tsx` 里 `Dialog` 只是 Radix `Root` 的别名，关闭按钮、Esc 和点击遮罩的处理都在 `DialogContent` 里，`dismissible` 属性应加在 `DialogContent`（或由受控的 `open` 与 `onOpenChange` 配合）。设计写"给 Dialog 加属性"，指向的组件不对。设计也没有列出对应的组件测试（提交中按 Esc、点遮罩、点关闭键都不关闭；`dismissible` 恢复后可以关闭） | 写明属性加在 `DialogContent`，并在 `performance-design.md` 第 6 节增加这三个操作的组件测试 | New |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-design/performance-design.md > 第 2 节 `useMediaQuery` | 没有写明钩子首次渲染时就同步读取 `matchMedia`（例如 `useSyncExternalStore`）。如果先渲染默认的"桌面"再在 effect 里更正，360 px 手机会先渲染一次表格再切换成卡片，既多一次渲染，也可能让组件测试和 Playwright 的第一次断言拿到表格 | 写明首次渲染同步读取，订阅 `change` 事件；jsdom 没有 `matchMedia` 时才回退为桌面 | New |

> R-01 Reviewer note: `functional-spec.md` 第 3 节已登记 `STALE`（`path` 为 `['trip']`，出行已删除返回 `NOT_FOUND`），第 5 节 `TripChange` 三种形状都带 `basis: string`，写回清单也列了 `DUPLICATE`、`STALE` 和 `basis`。`security-design.md` 第 3 节与之一致（`VALIDATION_FAILED` 加 `STALE`）。`ISSUE_CODES` 现在还没有这两个值，属于代码生成阶段的写回项，设计已写明

> R-02 Reviewer note: `security-design.md` 第 2 节改为"先校验后写入，校验失败直接 `return err`（空事务），只有写入阶段的意外错误才抛出并回滚"，与现有 `write()` 加 `guardStorage` 的行为一致（已对照 `householdFactsRepository.ts` 第 91 至 99 行）。`performance-design.md` 第 4 节与第 2 节不再矛盾，`previewTripChange` 是只读事务

> R-03 Reviewer note: `logical-components.md` 和 `performance-design.md` 第 6 节都把 Dialog 的 `dismissible` 列为 `packages/ui` 的改动，并写明三个 Radix 事件和隐藏关闭按钮。遗留的两个小问题见下方 New findings

> R-04 Reviewer note: `traceability.json` 的 28 个 ID 覆盖了 `performance-requirements.md`、`security-requirements.md`、`tech-stack-decisions.md` 里出现的全部 U3 要求 ID；`NFR5.2`、`NFR6.9`、`NFR6.13` 为 `Deferred`（`u8-release`），`NFR4.3`、`NFR10.4`、`NFR11.3`、`NFR11.4`、`NFR13.3`、`NFR14.3` 已加入并为 `OK`

> R-05 Reviewer note: "CSS 媒体查询"一句已删除，只保留 `useMediaQuery` 加 `matchMedia`，写明了 jsdom 回退为桌面和用 `vi.stubGlobal` 模拟。首次渲染是否同步读取没有写明，见 New findings

> R-06 Reviewer note: `performance-design.md` 第 8 节 NFR13.3 已列出 `defaultNow` 的使用点和测试辅助文件，并作为独立步骤。列表仍有遗漏，见 New findings

> R-07 Reviewer note: `basis` 现在包含 `purpose`、`destinations`、`notes` 和参与记录字段，恒定时钟下也会变化。拼接分隔方式仍未规定，见 New findings

> R-08 Reviewer note: 查询计数改为对 `db.trips.bulkGet` 和 `db.tripParticipations.where` 做 `vi.spyOn`，孤立参与记录跳过，`planTripChange` 的 `context` 类型在 `security-design.md` 第 3 节完整给出

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 代码核对：`packages/ui/src/components/dialog.tsx` | `Dialog = DialogPrimitive.Root`；关闭按钮和事件处理在 `DialogContent`；没有 `dismissible` | 设计把它列为待改动，不再声称是现成能力，R-03 成立为已修复；属性位置见 Minor |
| 代码核对：`packages/domain/src/contracts/common.ts` `ISSUE_CODES` | 没有 `DUPLICATE`、`STALE` | 两者都登记在 `functional-spec.md` 和设计的写回清单里，由代码生成阶段加入 |
| 代码核对：`defaultNow` 使用点 | `db.ts`（定义和 `openDatabase`）、`settingsRepository.ts`、`householdFactsRepository.ts`；`persistence/src` 里没有其他 `Date.now` 或 `new Date(` | 设计列出的使用点正确；删除后新增的 lint 规则在源码里不会有别的违规 |
| 代码核对：`householdFactsRepository.ts` `write()` | 事务体 `return err` 会正常提交，抛错才回滚并由 `guardStorage` 包成 `StorageFailure` | 与"先校验后写入"的机制一致 |
| 追溯检查：`traceability.json` 与 nfr-requirements 三个文件的 ID | 全部 U3 要求 ID 都在 `upstream_ids` 和 `coverage` 中，状态与正文一致 | R-04 已解决 |
| 一致性检查：`functional-spec.md` 第 3、5 节与 `security-design.md` 第 3 节 | `STALE`、`path`、`NOT_FOUND`、`basis` 三处一致 | 没有新增矛盾 |

### Summary

第一轮的 4 个 Major 和 4 个 Minor 都已在设计和功能规格里解决，修改没有引入 Critical 或 Major 级别的新矛盾。剩下 4 个 Minor（`basis` 分隔方式、`openDatabase` 调用点清单、`dismissible` 的加载位置与测试、`useMediaQuery` 首次渲染），不影响开发者按设计实现，所以是 READY。
