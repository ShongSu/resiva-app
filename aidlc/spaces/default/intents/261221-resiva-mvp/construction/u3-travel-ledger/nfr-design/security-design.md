# U3 u3-travel-ledger — 安全设计（Security Design）

依据：`construction/u3-travel-ledger/nfr-requirements/security-requirements.md`（NFR1.4、NFR2.10 至 NFR2.12、NFR3.6、NFR8.4、NFR8.5、NFR12.5）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`。U1、U2 建立的安全措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验）照常适用。

## 1. 误删和确认（NFR3.6）

- 编辑或删除共享出行（两个或更多参与人）时，先显示 `TripScopeDialog`（"只改（删）这一个人 / 所有同行人"），默认焦点在"只改（删）这一个人"，选择后立刻读取预览（`previewTripChange`）。
- 预览对话框：加载中"确认"禁用；加载失败显示错误代码并保持"确认"禁用；有冲突时"确认"禁用；点"确认"后立刻禁用所有按钮、Esc 和关闭键，直到结果返回（防止重复提交和中途关闭）。
- 删除确认框（单人出行或预览后）默认焦点在"取消"；取消和关闭不改变任何数据。
- 删除没有撤销；确认框文字写明"删除后无法恢复，备份功能在后续版本提供"。

## 2. 共享出行的原子性（NFR8.4）

- `saveTrip` 和 `applyTripChange` 各自一个 Dexie `rw` 事务，范围 `trips`、`tripParticipations`、`people`。机制与 U2 的 `deletePerson` 相同：事务内 **先读取并用 `planTripChange`（或 `saveTrip` 的校验）校验全部参与人，校验全部通过后才开始写**；校验失败时在写入之前直接 `return err(...)`，此时事务里没有任何写入，提交的是一个空事务，数据不变（不使用抛错来回滚，因为 `write()` 经 `guardStorage` 会把抛出的错误变成 `StorageFailure`，而校验失败应该是 `Result` 错误）。
- 写入顺序：先写 `trips`，再逐个参与人写 `tripParticipations`；写入阶段任何一步抛错（数据库故障），Dexie 回滚整个事务，错误由 `guardStorage` 包装成 `StorageFailure` 抛出，不重试，不发 `DataChanged`。
- 测试：保存时让第二个人的写入抛错（T3）、重叠导致拒绝（T8）、删除中途失败（T18）；每次都用重新读取（重新打开数据库连接）核对没有半途数据（T32）。

## 3. 预览与确认一致（NFR8.5）

- `packages/domain` 的纯函数 `planTripChange(existing, change, context)` 是计划和校验的唯一实现，`context` 的类型是 `{ today: IsoDate; archivedProfileIds: ReadonlySet<Id>; knownProfileIds: ReadonlySet<Id>; otherParticipationsByProfile: ReadonlyMap<Id, ReadonlyArray<{ tripId: Id; departureDate: IsoDate; returnDate: IsoDate | null }>> }`（每个受影响的人在这次出行之外的参与记录，由存储层查好再传入，所以 domain 不碰存储）。`previewTripChange` 只返回它的结果，`applyTripChange` 用它决定要写什么。预览的 `conflicts` 和 `applyTripChange` 失败时返回的 `issues` 是同一个列表。
- **`basis`（防止预览之后数据被改）**：`basis` 是一个字符串，由 `tripId`、出行的 `updatedAt`、出行的 `purpose`、`destinations`、`notes`，以及每条参与记录（按 id 排序）的 `id`、`profileId`、`departureDate`、`returnDate`、`ongoing` 组成的指纹：把这些值按固定顺序放进一个数组，用 `JSON.stringify` 序列化成字符串（不用 crypto，长度不重要；用 JSON 是为了字段边界明确，自由文本里的分隔符不会造成两组不同内容得到同一个指纹）。测试：目的和备注内容恰好互换位置、或文字里含引号和逗号时，指纹不同。把内容字段也放进去，是为了在测试用恒定时钟时，另一个连接只改目的或备注，指纹同样会变。`TripChange.basis` 由界面在打开编辑或删除时用 `computeTripBasis(trip)`（`packages/domain`）算出。
- `applyTripChange` 在写事务内重新读取这次出行：出行已不存在时返回 `NOT_FOUND`；存在但重新算出的 `basis` 与传入的不同，返回 `VALIDATION_FAILED`，`issues` 为 `[{ path: ['trip'], code: 'STALE' }]`，不写任何数据；`basis` 相同时再用 `planTripChange` 重做 V4 和 V5 检查（其他人的出行可能在这期间变了）。
- 任何写入出行或参与记录的方法都要更新出行的 `updatedAt`（使用注入的 `now()`），这样出行本身的指纹随之变化。
- **写回**：`STALE` 是新增的细分代码（加入 `ISSUE_CODES`），`TripChange` 的两种 `update` 和 `delete` 都带 `basis: string`。这两项已写入 `functional-spec.md` 第 3、5 节，并在代码生成的契约文档步骤里写回 `contract-summary.md` 的 C1。
- 测试：预览后用另一个连接改动出行（时间固定的情况下只改备注也要被拒绝），确认被拒绝且数据不变（`STALE`）；出行已被删除时返回 `NOT_FOUND`；预览与实际结果逐项相等（T10、T11、T12、T29）。

## 4. 文字和国家代码（NFR2.10、NFR2.11）

- 目的、备注、目的地只作为文本显示（React 默认转义，ESLint 已禁止 `dangerouslySetInnerHTML`）。
- 写入用严格的 zod 结构：目的 ≤ 200、备注 ≤ 2000、目的地每项必须在 `packages/domain` 的国家代码清单里且不重复（`INVALID`、`DUPLICATE`）、日期是有效日历日（`INVALID_DATE`）、不晚于今天（`FUTURE_DATE`）。读出用宽松的结构（目的地接受旧的自由文本，NFR11.4）。
- 校验放在存储接口，界面上的提示只是提前告知。

## 5. 归档规则（NFR2.12）

- `planTripChange` 对"新加入的参与人"（现有参与记录里没有的人）检查已归档（V5，`PERSON_ARCHIVED`），已经在出行里的已归档的人保持原样；检查所需的归档状态在写事务内从 `people` 表读取。

## 6. 日志和隐私（NFR12.5）

- 保存、编辑、删除、读取失败时只调用 `logErrorCode(code)`，不传入昵称、日期、目的、备注、目的地或搜索文字。
- 筛选条件和搜索文字只存在 React 组件的状态里：不写入网址（网址里只有 `tab` 参数）、不写入 localStorage、不写入日志。
- 出行列表读取失败时界面显示"暂时无法读取出行"和错误代码。
- 测试：在失败路径上用 `vi.spyOn(console, 'error')` 收集输出，断言不含测试昵称、日期、备注和搜索文字（T24）。

## 7. 网络（NFR1.4）

- 国家名称来自设备自带的 `Intl.DisplayNames`，没有任何网络请求。
- Playwright 的网络检查（U1 已有的 `network-and-csp.spec.ts` 的模式）加入"添加共享出行、编辑、删除"三个流程。

## Sources

- `construction/u3-travel-ledger/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`
- `construction/u3-travel-ledger/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
