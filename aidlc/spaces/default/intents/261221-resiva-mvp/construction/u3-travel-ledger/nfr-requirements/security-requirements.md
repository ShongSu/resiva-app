# U3 u3-travel-ledger — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR8、NFR12）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、`aidlc/spaces/default/memory/project.md`。U1 的安全措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验）和 U2 的要求照常适用。

## 1. U3 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 误删共享出行 | 想只删一个人，却删了所有同行人的记录 | NFR3.6 |
| 多人保存只写了一半 | 保存途中失败，Mom 有记录而 Dad 没有 | NFR8.4 |
| 预览和实际结果不一致 | 预览说无冲突，确认时却改坏了别人的记录 | NFR8.5 |
| 注入内容 | 目的、备注、目的地中含 HTML 或脚本 | NFR2.10 |
| 脏数据 | 目的地写入任意字符串，或日期不是有效日历日 | NFR2.11 |
| 搜索关键词泄露 | 搜索文字被写入日志或网址 | NFR12.5 |
| 泄露隐私 | 新增网络请求、国家名称从网络获取 | NFR1.4 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR3.6 | 改和删共享出行前，必须先问"只改（删）这一个人"还是"所有同行人"，并显示预览；预览加载失败时"确认"禁用；删除确认框默认焦点在"取消"；取消时任何数据都不变 | 组件测试和存储测试（T10、T15、T16、T18） | AC3.6.1、AC3.7.1 |
| NFR8.4 | 共享出行的保存、编辑、删除都在一个 Dexie 事务里完成；任何一个参与人校验失败或写入失败，整次不生效，不发通知，重新读取后数据与操作前一致 | 单元测试，模拟中途失败（T3、T8、T18、T32） | AC3.5.3、NFR8 |
| NFR8.5 | `previewTripChange` 和 `applyTripChange` 共用 `packages/domain` 里的一个纯函数来计算"将改动、保持不变、新增、移除"和全部校验问题（V1 至 V8 的 `issues` 列表），所以相同输入、相同数据下，预览列出的内容和确认后的实际结果逐项相等；`applyTripChange` 返回的错误与预览的 `conflicts` 列出同样的 `issues`。预览与确认是两次独立的读写：`applyTripChange` 不信任预览，在写事务内重新读取数据并重做重叠检查（V4）和归档检查（V5），数据在两者之间变了（例如另一个窗口改了出行）时拒绝并提示重试。机制：`TripChange` 带一个 `basis` 值（打开编辑时读到的这次出行及其全部参与记录的 `updatedAt` 汇总），`applyTripChange` 在事务内重新计算并比较，不一致就拒绝，`VALIDATION_FAILED` 加新的细分代码 `STALE`，数据不变；`basis` 和 `STALE` 在代码生成阶段写回契约 C1 和功能规格（它们是对 WF2 的实现层补充，不改变用户可见的流程，界面提示"这条出行刚被改动过，请重新打开再试"） | 单元测试：同一输入下预览与实际结果逐项相等；模拟预览后数据被另一个连接改动，确认被拒绝且数据不变 | functional-spec WF2 |
| NFR2.10 | 目的、备注只作为文本显示；长度有上限（目的 200、备注 2000 个字符）；写入前用 zod 校验；ESLint 已禁止 `dangerouslySetInnerHTML` | 单元测试 | NFR2 |
| NFR2.11 | 目的地只保存有效的国家代码，不重复；日期必须是有效的日历日；存储接口拒绝不符合的输入（`VALIDATION_FAILED`），不只靠界面 | 单元测试（T26） | functional-spec V1、V7 |
| NFR2.12 | 已归档的人不能加入新出行的规则（`PERSON_ARCHIVED`）在编辑和新增同行人时同样由存储接口执行，只检查本次新加入的人 | 存储测试（T27） | functional-spec V5 |
| NFR12.5 | 保存、编辑、删除、读取（包括出行列表读取失败，界面只显示"暂时无法读取出行"和错误代码）失败时只用 `logErrorCode` 输出错误代码；不输出昵称、日期、目的、备注、目的地或搜索文字；筛选和搜索条件不写入网址、本地存储或日志 | 组件测试断言控制台输出（T24）；代码审阅 | NFR12 |
| NFR1.4 | U3 不新增任何网络请求；国家名称用设备自带的 `Intl.DisplayNames` 生成，不从网络获取；端到端网络检查覆盖添加、编辑、删除共享出行 | Playwright 请求记录 | NFR1、Q5 |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR8、NFR12
- `construction/u3-travel-ledger/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- `aidlc/spaces/default/memory/project.md`

## Assumptions & Open Questions

None.
