# U3 u3-travel-ledger — 性能设计（Performance Design）

依据：`construction/u3-travel-ledger/nfr-requirements/performance-requirements.md`（NFR5.3、NFR6.9 至 NFR6.13、NFR7.3）、`tech-stack-decisions.md`（NFR4.3、NFR10.4、NFR11.3、NFR11.4、NFR13.3、NFR14.3）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C3）。

## 1. 列表查询（NFR6.9、NFR6.10、NFR7.3）

`listTrips(filter)` 的执行步骤（`packages/persistence`）：

1. 取候选参与记录：`filter.profileId` 是具体的人时，用 `tripParticipations` 的 `profileId` 索引（`where('profileId').equals(id)`）；是 `'all'` 时读取全部参与记录（没有可用索引，规模见 NFR7.3：5 人、每人 1,000 次出行，全表约 5,000 条，一次读取）。
2. 在内存里对候选参与记录应用时间和状态条件：时间条件按"离开日期到返回日期（进行中算到仓储的 `today()`）与所选时间有重叠"；状态按这条参与记录自己的 `ongoing`。
3. 用 `tripId` 批量取出行（`trips.bulkGet(ids)`），再用 `tripParticipations.where('tripId').anyOf(ids)` **一次**取回这些出行的全部参与记录（给"同行"栏和编辑表单使用）。国家条件在这一步对出行的 `destinations` 做内存过滤。
4. 返回的每一项是一次出行带全部参与记录，附 `matchedParticipationIds`；整体按匹配参与记录里最晚的离开日期倒序，进行中的在最前。

查询次数固定（步骤 1、3 各一到两次批量查询），不随出行条数增长，不对每条参与记录各查一次（NFR6.10）。`bulkGet` 对不存在的出行返回 `undefined`，这样的孤立参与记录直接跳过（不返回、不报错）。测试：在 1,000 次出行的数据上，用 `vi.spyOn(db.trips, 'bulkGet')`、`vi.spyOn(db.tripParticipations, 'where')` 等对 Dexie 表方法计数，断言调用次数不超过固定值，且在 100 次和 1,000 次出行下相同。

筛选条件的任何改变都重新调用一次 `listTrips`；搜索文字只在界面的 `useMemo` 里对已读到的行过滤，不调用存储（NFR6.10）。搜索匹配的国家名称用当前语言的名称表，在语言或数据变化时预先算出一次，不在每个字符输入时重新生成。

## 2. 列表渲染（NFR6.9、NFR6.13）

- U3 渲染全部符合条件的行，不做分页和虚拟滚动；行组件用 `React.memo`，行的 `key` 是参与记录 id，筛选和搜索时只有进出结果集的行重新渲染。
- U8 用 Playwright（4 倍 CPU 降速）在 1,500 条参与记录上测 NFR6.9 和 NFR6.10；超出目标时在 U8 加分页或虚拟滚动，不在 U3 预先做。
- 桌面表格和手机卡片共用同一份行数据，不同时渲染两份（避免两倍的节点数）。用 `apps/web` 里的 `useMediaQuery('(min-width: 768px)')` 钩子选择渲染哪一种；钩子用 `useSyncExternalStore`（或在 `useState` 的初始化函数里同步读取 `matchMedia(...).matches`），首次渲染就用真实结果，360 px 的手机不会先渲染一次表格再切换；在 `window.matchMedia` 不存在时（jsdom）返回"桌面"，组件测试需要手机布局时在测试里用 `vi.stubGlobal('matchMedia', ...)` 模拟，并监听 `change` 事件以便窗口大小变化时切换。

## 3. 重叠检查和计划计算（NFR7.3、NFR8.5）

- 区间重叠沿用 U2 的 `findRangeOverlap`（排序后比较相邻区间，O(n log n)）；进行中的出行把结束日期看作无限远。
- 新增的纯函数 `planTripChange(existing, change, context)` 放在 `packages/domain`：输入这次出行的现有数据、改动、每个受影响的人的其他出行（用于重叠检查）、已归档的人 id 集合、`today`；输出 `{ changed, unchanged, added, removed, commonChanged, issues }`。`previewTripChange` 和 `applyTripChange` 都调用它（NFR8.5）。
- 受影响的人最多是这次出行的参与人，每个人的"其他出行"用 `profileId` 索引一次取回；10 个参与人、每人 1,000 次出行时检查是 10 次索引查询加内存比较。
- 测试覆盖 1,000 次出行的重叠检查、10 人共享出行的保存、编辑、删除（NFR7.3）。

## 4. 事务、通知和缓存（NFR6.11、NFR6.12）

- 每个写方法（`saveTrip`、`applyTripChange`）在一个 Dexie `rw` 事务里完成，事务范围是 `trips`、`tripParticipations`、`people`（V5 归档检查）；任何一步抛错 Dexie 自动回滚，包装成 `StorageFailure` 抛出，不重试。
- 成功后只发一条 `DataChanged`（kind `trip`），`profileIds` 是"改动前后参与人的并集"（包括被移除的人），U1 的计算缓存据此只让这些人失效。
- `previewTripChange` 是只读事务：不写入、不发通知，用与写事务相同的读取函数。

## 5. 预览与确认之间的数据变化（NFR8.5）

- 打开编辑时，界面读到这次出行的完整数据并计算 `basis`（见安全设计第 3 节）；`TripChange` 带着它。
- `applyTripChange` 在事务内重新读取并计算 `basis`，与传入的不同则拒绝（细分代码 `STALE`），数据不变；界面提示"这条出行刚被改动过，请重新打开再试"，并关闭预览对话框。
- 预览和确认之间没有任何缓存，不会因为缓存过期给出错误的预览。

## 6. 界面（NFR5.3、NFR4.3）

- 360 px 宽度用卡片：每张卡片分两行（人员和日期、目的地和操作），按钮最小 44×44 px，不横向滚动；不小于 768 px 用表格。
- 表单中"单独设置日期"默认折叠，每个人一个 `details`，键盘可展开折叠。
- 对话框打开时焦点在第一个字段（"改谁"对话框在默认选项上，删除确认框在"取消"上），关闭后回到触发按钮；焦点陷阱沿用 `packages/ui` 的 Dialog。提交进行中禁止关闭是 **`packages/ui` 的改动**：给 `DialogContent`（`Dialog` 只是 Radix `Root` 的别名）加一个 `dismissible` 属性（默认 `true`），为 `false` 时隐藏内置关闭按钮，并在 Radix 的 `onEscapeKeyDown`、`onPointerDownOutside`、`onInteractOutside` 里 `preventDefault()`；U3 的预览、删除、保存对话框在提交进行中传 `dismissible={false}`，结果返回后恢复。组件测试断言：提交进行中按 Esc、点遮罩、点关闭键（此时已隐藏）都不会关闭，结果返回后恢复可关闭。这同时处理 U2 审阅里"删除进行中对话框仍可用 Esc 关闭"的 Minor 问题。
- Playwright 在 360 px 和 1280 px 下打开出行页、添加表单、"改谁"、预览、删除确认框，做 axe 扫描并**断言触摸目标尺寸**（NFR5.3）；组件测试用纯键盘完成"添加共享出行"和"取消删除"，断言焦点顺序。

## 7. 文案和国家名称（NFR11.3、NFR11.4）

- 带人数、日期、国家名称的句子用 i18next 整句插值，不拼接片段；带数量的英文句子用 `_one` / `_other`，中文只有一种形式；键一致性测试沿用 U2 的"去掉复数后缀"比较。
- `packages/i18n` 新增 `formatCountryName(code, language)`：用 `Intl.DisplayNames(language, { type: 'region' })`，遇到不认识的代码（返回值等于代码本身）原样显示代码；一个按语言缓存的 `Intl.DisplayNames` 实例，避免每行重新创建。
- 国家多选的选项按 `Intl.Collator(language)` 对名称排序。
- 测试：清单里每个代码在两种语言下都能解析出与代码不同的名称，不断言具体名称文字。

## 8. 其他

| ID | 设计 |
|---|---|
| NFR10.4 | `planTripChange`、重叠和归档检查、`originalShared` 的计算（`computeOriginalShared`）放在 `packages/domain`；Dexie 操作和筛选只在 `packages/persistence`；搜索匹配在 `apps/web`；边界 lint 规则不变 |
| NFR13.3 | 仓储构造函数接收 `today()` 和 `now()`；`apps/web` 的 `main.tsx` 同时传入；`packages/persistence/src` 的 ESLint 规则扩展为禁止 `Date.now()` 和 `new Date()`，删除 `db.ts` 里的 `defaultNow`；依赖它的 `db.ts`、`settingsRepository.ts`、`householdFactsRepository.ts`（`deps` 对象里的 `now`）、`apps/web/src/main.tsx` 和 `apps/web/src/test/appHarness.tsx` 里的调用，以及 persistence 测试的 `helpers.ts`、`infrastructure.test.ts`、`householdFacts.test.ts`、`migrations.test.ts`，都改为显式传入 `now`（测试传入固定值）；改完后在代码中搜索 `defaultNow`、`Date.now`、`new Date` 确认没有遗漏。这些改动列入 U3 代码计划的一个独立步骤 |
| NFR14.3 | `vitest.config.ts` 的 `coverage.thresholds` 为 `packages/domain/src/**` 加 95% 的行覆盖门槛；V1 至 V9 和 T1 至 T33 都有测试 |

## Sources

- `construction/u3-travel-ledger/nfr-requirements/performance-requirements.md`、`tech-stack-decisions.md`
- `construction/u3-travel-ledger/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
