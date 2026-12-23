# U4 u4-citizenship-results — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR8、NFR12）、`construction/u4-citizenship-results/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、`aidlc/spaces/default/memory/project.md`。U1 至 U3 的安全措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验）照常适用。

## 1. U4 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 把推测当作结论 | 结果卡片上出现"合格 / 不合格"，或在信息不完整时显示一个看起来确定的天数 | NFR8.6、NFR11.5 |
| 结果被保存后过期 | 把算出的结果存进数据库，之后事实变了结果还在 | NFR3.7 |
| 计算不确定 | 同样的输入因为记录顺序或系统日期不同得到不同的结果 | NFR8.7、NFR13.4 |
| 设置值被篡改或损坏 | 安全余量被写成负数、很大的数或文字，导致建议天数异常 | NFR2.13 |
| 官方链接被替换 | 说明面板里的来源链接指向非官方网站 | NFR2.14 |
| 泄露隐私 | 计算、说明和提醒的日志里带昵称、日期、证件信息；新增网络请求 | NFR12.6、NFR1.5 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR8.6 | 结果对象和界面文案里没有 `isEligible`、`eligible`、`qualified` 之类的字段或词；`needs-review` 时卡片（说明面板之外的部分）不显示天数，说明面板里的天数放在 `data-testid="panel-days"` 里并标"未完成"，测试用 `fireEvent.toggle` 展开 `details`；"含未确认日期"时同时显示天数和未知天数；每张卡片带"这只是计算结果，不是官方结论"的一行说明；所有结果带规则版本、来源和"边界规则待核实"的状态 | 单元测试遍历结果对象的键；组件测试断言：`needs-review` 的卡片里没有带 `data-testid="days-count"` 的天数元素（卡片上的天数都放在这个测试标记里，日期区间和版本号不受影响），而 `met-with-unconfirmed` 的卡片有（T9、T10、T15） | FR10.5、FR10.3 |
| NFR3.7 | 计算结果不写入任何存储：每次打开或事实改变时由纯函数重新计算；缓存只在内存里，页面关闭即丢弃；备份（U6）只含事实和设置，不含结果 | 存储测试：数据库的表名固定为已知的一组（U1 的七张表加 U2 的三张），不含任何结果表；用 U4 的所有写入路径（保存设置、证件）操作后，再检查没有新增表或新增字段保存结果；`LocalSettings` 的 zod 结构里没有结果字段（单元测试遍历结构的键）；代码审阅 | FR10、NFR3 |
| NFR8.7 | `evaluatePrResidency`、`evaluateCitizenshipResidency` 是纯函数：相同输入（含 `knownThrough`）得到相同输出；不读系统日期、不读随机数、不修改传入的快照；输入里的区间和出行的顺序不影响结果 | 单元测试：打乱记录顺序后结果逐项相等；冻结快照对象后调用不报错 | NFR8、NFR13 |
| NFR2.13 | 设置值只在存储接口和界面两处校验。写入严格：`citizenshipSafetyMarginDays` 是 0 至 365 的整数，`documentReminderDays` 是 90、180、365 之一，否则 `update()` 返回 `VALIDATION_FAILED`。读出宽松：`settingsRepository.read()` 在 zod 解析之前先把这两个字段规范化（`citizenshipSafetyMarginDays`：不是数字或不是整数按 30，小于 0 按 0，大于 365 按 365；`documentReminderDays`：缺省或不在 90、180、365 里按 180），规范化后再解析，所以一行损坏的设置不会让 `read()` 抛错，也不会挡住 `update()`（它先 `read()`）修复；其他字段的损坏仍按原有的 `CORRUPT_DATA` 处理 | 单元测试：读出 400、-5、"abc"、1.5、缺省的提醒范围、非法的提醒范围；`update()` 能修复这些行（T32）；组件测试 | NFR2、NFR12 |
| NFR2.15 | 计算日期在界面和调用引擎前都校验：必须是有效的日历日，不早于 1900-01-01，不晚于今天起 5 年；无效时不调用引擎，显示字段错误并保持上一个有效的计算日期。设备时钟明显错误（例如被改到很早或很晚）时，计算日期的范围和"将来"的判断都以设备时钟为准，应用不联网校时；结果说明里写出本次使用的计算日期和 `knownThrough`，便于核对 | 组件测试（无效日期、早于 1900、晚于 5 年后）；单元测试 | NFR2、FR10 |
| NFR2.14 | 说明面板里的来源链接只来自内置的规则定义（官方网站），不接受用户输入；链接用普通的 `<a>`，`target="_blank"` 加 `rel="noopener noreferrer"`，应用本身不请求这些链接；点击才会离开应用 | 单元测试检查规则定义里的链接（以及卡片上的官方资料链接，如"这不代表已失去 PR 身份"旁的链接，它们都取自规则定义，不另写）：用 `new URL()` 解析，协议是 `https:`，主机名等于白名单里的某个域名，或以 `.` 加该域名结尾（白名单：`canada.ca`、`ircc.canada.ca`、`laws-lois.justice.gc.ca`、`cic.gc.ca`；所以 `www.canada.ca`、`eservices.cic.gc.ca` 通过，`evilcanada.ca` 和 `canada.ca.evil.com` 不通过，并有这两个反例测试）；组件测试检查 `rel` | NFR1、NFR2 |
| NFR12.6 | 计算失败、设置保存失败、证件读取失败时只用 `logErrorCode` 输出错误代码；不输出昵称、日期、天数、证件昵称或到期日；计算日期、结果和说明不写入网址、本地存储或日志（计算日期只是页面状态） | 组件测试断言控制台输出（T32 和失败路径）；代码审阅 | NFR12 |
| NFR1.5 | U4 不新增任何网络请求；规则定义、来源链接文字、核对日期都内置在应用里，断网时说明面板照常显示；端到端网络检查覆盖总览、说明面板和设置 | Playwright 请求记录；断网端到端（T14） | NFR1、FR11.2 |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR8、NFR12
- `construction/u4-citizenship-results/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- `aidlc/spaces/default/memory/project.md`

## Assumptions & Open Questions

None.
