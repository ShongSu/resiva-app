# U2 u2-household-profiles — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR12）、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、`aidlc/spaces/default/memory/project.md`。U1 建立的安全措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验）照常适用。

## 1. U2 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 误删家人的记录 | 点错"永久删除" | NFR3.3 |
| 删除不彻底 | 删除后还留有这个人的证件或例外 | NFR3.4 |
| 注入内容 | 备注、证据备注、证件昵称中含 HTML 或脚本 | NFR2.8 |
| 录入敏感证件信息 | 用户把证件号写进备注 | NFR3.5 |
| 绕过归档规则 | 其他单元直接调用存储接口把归档的人加进出行 | NFR2.9 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR3.3 | 永久删除前必须二次确认，确认框列出将删除的数量和"建议先备份"；默认焦点在"取消"；取消时任何数据都不变 | 组件测试和存储测试（T12、T13） | FR2.3、AC2.3.1、AC2.3.3 |
| NFR3.4 | 删除一个人时，他在全部表中的记录（档案、身份、覆盖、例外、排除期、证件、出行参与）都在同一事务里删除，删除后用他的 id 查询每张表都为空 | 存储测试 | FR2.3、NFR8 |
| NFR3.5 | 证件只有类型、到期日和昵称字段，没有证件号字段；证件昵称旁提示"不要填写证件号" | 组件测试检查字段 | FR14.1 |
| NFR2.8 | 备注、证据备注、证件昵称只作为文本显示；长度有上限（备注 500 个字符，昵称 40 个字符）；写入前用 zod 校验 | 单元测试；ESLint 已禁止 `dangerouslySetInnerHTML` | NFR2 |
| NFR2.9 | 存储接口拒绝把已归档的人加入新出行（`PERSON_ARCHIVED`），不只靠界面 | 存储测试（T20） | functional-spec V10 |
| NFR1.3 | U2 不新增任何网络请求；端到端网络检查覆盖人员详情和删除流程 | Playwright 请求记录 | NFR1 |
| NFR12.4 | 删除、归档和校验失败时只用 `logErrorCode` 输出错误代码，不输出昵称、日期或备注 | 代码审阅 | NFR12 |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR8、NFR12
- `construction/u2-household-profiles/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- `aidlc/spaces/default/memory/project.md`

## Assumptions & Open Questions

None.
