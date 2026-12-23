# U2 u2-household-profiles — 安全设计（Security Design）

依据：`construction/u2-household-profiles/nfr-requirements/security-requirements.md`（NFR1.3、NFR2.8、NFR2.9、NFR3.3 至 NFR3.5、NFR12.4）及其审阅 review-01.md、`tech-stack-decisions.md`、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、`inception/requirements-analysis/requirements.md`（NFR3、NFR11）。U1 的安全设计（CSP、只连接本站、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验、`CORRUPT_DATA`）照常适用，本文只写 U2 新增的部分。

## 1. 删除确认（NFR3.3）

- 删除确认框用 `packages/ui` 的 Dialog；打开时焦点在"取消"，Esc 等同于取消。
- 打开后调用 `previewDeletePerson(id)`；返回前"永久删除"禁用，失败时一直禁用。
- "永久删除"按钮点击后立即禁用，防止重复提交。
- 预览和删除之间数据可能变化（例如另一个标签页刚加了一条出行）：`deletePerson` 在事务里重新统计，返回实际删除的数量；如果与预览不同，成功提示里显示实际数量（"已删除 Dad：出行参与记录 13 条"），不会悄悄多删或少删。

## 2. 删除彻底（NFR3.4）

`deletePerson` 在一个 Dexie `rw` 事务里覆盖 people、statusPeriods、coveragePeriods、ruleExceptions、exclusionPeriods、documents、tripParticipations、trips 八张表：

1. 按 `profileId` 删除这个人在 statusPeriods、coveragePeriods、ruleExceptions、exclusionPeriods、documents、tripParticipations 中的记录；
2. 对他参加过的每次出行，检查是否还有其他参与人，没有就删除出行本身；
3. 删除 people 中的这个人。

测试在删除后用他的 id 查询上述每张表，结果都为空；共享出行中其他人的参与记录数不变（functional-spec T10、T11）。U5 建立计划表后，把计划参与记录加入同一个事务（契约 C4）。

## 3. 敏感记录的明文存储（NFR3，审阅 R-01）

U2 新增的入籍排除期（服刑、假释、缓刑）和证件到期信息比 U1 的数据更敏感，但仍按 NFR3 的既定做法以明文存储在浏览器的 IndexedDB 中（备份加密不在范围内，requirements 第 7 节）。设计上的补充：

- "特殊情况"分组和"证件"分组的顶部各显示一行说明："这些记录只保存在本设备的浏览器中，没有加密。请开启设备锁屏，不要在共用电脑上录入。"
- 入籍排除期的类别只记录类型（服刑、假释、缓刑、其他），备注字段提示"只写你自己需要的说明，不要写案件编号"。
- 证件昵称和所有备注字段的提示文字："不要填写证件号"（NFR3.5）。
- U6 的备份导出会把这些记录一并导出，届时导出前的"备份文件未加密"警告覆盖它们（FR16.1）。

## 4. 防注入和长度限制（NFR2.8）

- 备注和证据备注最多 500 个字符，证件昵称最多 40 个字符，由 zod 结构在存储接口里检查，返回 `TOO_LONG`；界面上的输入框设置相同的 `maxLength`。
- 所有文字只作为 React 文本显示。

## 5. 归档规则在存储层执行（NFR2.9）

- `saveTrip` 和 `applyTripChange` 在 U2 中加入 V10 检查（这两个方法属于 U1 建立的 C1，U2 扩充它们）：在写入事务内读取每个参与人的 `archived`；新建出行时任何参与人已归档 → 返回 `PERSON_ARCHIVED`。
- 编辑已有出行时，只检查本次新加入的参与人（与出行原有的参与记录比较）；原有的归档参与人可以保留、编辑日期或被移除。
- U3 扩充共享出行时继续使用同一个检查函数（`packages/domain` 中的纯函数 `findArchivedNewParticipants`），U5、U7 也调用同样的存储方法，所以不能绕过。

## 6. 日志（NFR12.4）

- 删除、归档和校验失败只调用 `logErrorCode(code)`，参数类型限定为错误代码。
- 组件测试中替换 `console.error`，执行删除失败、校验失败两条路径，断言输出里不含测试人物的昵称、日期或备注文字，使这一条可以自动验证。

## 7. 网络（NFR1.3）

- U2 不新增网络请求。U1 的端到端网络检查加入两个流程：打开人员详情并添加一段身份区间；删除一个人。

## Sources

- `construction/u2-household-profiles/nfr-requirements/security-requirements.md` 和 review-01.md
- `construction/u2-household-profiles/nfr-requirements/tech-stack-decisions.md`
- `construction/u2-household-profiles/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- `inception/requirements-analysis/requirements.md`

## Assumptions & Open Questions

None.
