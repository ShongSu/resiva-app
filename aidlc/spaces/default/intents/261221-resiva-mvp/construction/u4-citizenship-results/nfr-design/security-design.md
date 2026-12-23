# U4 u4-citizenship-results — 安全设计（Security Design）

依据：`construction/u4-citizenship-results/nfr-requirements/security-requirements.md`（NFR1.5、NFR2.13 至 NFR2.15、NFR3.7、NFR8.6、NFR8.7、NFR12.6）、`construction/u4-citizenship-results/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`。U1 至 U3 建立的安全措施照常适用。

## 1. 不下笼统结论（NFR8.6、NFR11.5）

- 结果对象类型里没有 `isEligible`、`eligible`、`qualified`；单元测试遍历若干种结果对象的全部键（递归），断言不含这些字段（沿用 U1 的 `FORBIDDEN_RESULT_FIELDS`）。
- 卡片的天数元素都带 `data-testid="days-count"`；`needs-review` 时卡片不渲染它们（只渲染标签、缺失清单、"去补充"）。说明面板里的天数用 `data-testid="panel-days"` 并写"未完成"。测试里展开 `details` 的办法：先把元素的 `open` 属性设为 `true`，再 `fireEvent(details, new Event('toggle'))`（jsdom 里点击 `summary` 不一定触发 `toggle`，只触发事件也不会自己改 `open`），然后再断言。
- 每张卡片固定带一行"这只是计算结果，不是官方结论"和"边界规则待核实"（当规则定义的 `boundaryStatus` 是 `pending`）。
- 文案词语检查：测试读取 `packages/i18n` 的两个 JSON，取 U4 命名空间（`result.*`、`explanation.*`、`reminders.*` 以及设置里入籍余量和提醒范围的键），中文不含"合格"，英文用不区分大小写的正则检查 `eligible` 和 `qualified`；失败信息指出键名。

## 2. 结果不落盘（NFR3.7）

- 计算结果只存在 `CalculationProvider` 的内存缓存里。存储层没有结果表，`LocalSettings` 的 zod 结构里没有结果字段；测试遍历 `LocalSettingsSchema` 的键断言不含结果字段，并断言 `db.tables` 的名字集合等于已知的十张表。
- `DataChanged` 到来时删除相关缓存条目；页面关闭缓存即丢弃。

## 3. 确定性（NFR8.7）

- 两个引擎函数是纯函数：不读系统日期，不修改传入的快照，不依赖输入数组的顺序（区间先合并排序）。
- 测试：用 `Object.freeze` 深度冻结快照后调用；把 `statusPeriods`、`participations`、`coveragePeriods`、`ruleExceptions`、`exclusionPeriods` 的顺序打乱后结果逐项相等；相同输入调用两次结果相等。

## 4. 设置的读写校验（NFR2.13）

- 写入严格：`LocalSettingsPatchSchema`（`.strict()`）里 `citizenshipSafetyMarginDays` 为 `z.number().int().min(0).max(365)`，`documentReminderDays` 为 `z.union([z.literal(90), z.literal(180), z.literal(365)])`；`update()` 先校验再写入，失败返回 `VALIDATION_FAILED`。
- 读出宽松：`packages/persistence/src/settingsRepository.ts` 里新增 `normalizeSettingsRow(row)`，在 `parseRow(LocalSettingsSchema, …)` 之前运行：
  - 行本身不是对象（`null`、数字、字符串）→ 直接用 `defaultSettings()`，并让界面显示一次"设置已重置为默认值"的提示（同时 `logErrorCode('CORRUPT_DATA')`）；`defaultSettings()` 新增 `documentReminderDays: 180`；
  - `citizenshipSafetyMarginDays`：不是有限数字或不是整数 → 30；小于 0 → 0；大于 365 → 365；
  - `documentReminderDays`：不在 90、180、365 里（含缺省） → 180；
  - 其他字段原样传给 `parseRow`，损坏时仍按原来的 `CORRUPT_DATA` 处理。
  `update()` 里先 `read()`，所以修复一行有坏值的设置不会被挡住。
- 界面：设置页的输入在保存前用同一套校验，错误提示在字段下方；保存失败只显示整句提示和错误代码。

## 5. 计算日期校验（NFR2.15）

- `apps/web/src/lib/calculationDate.ts` 的 `parseCalculationDate(value, today)`：必须是有效的日历日、不早于 `1900-01-01`、不晚于 `addYears(today, 5)`；否则返回错误，不调用引擎，字段下方显示原因，保持上一个有效的计算日期。
- 设备时钟错误时：范围和"将来"的判断都以设备时钟为准，应用不联网校时。说明面板写出本次的计算日期、"计算到"和 `knownThrough`，便于核对。

## 6. 官方链接（NFR2.14）

- 规则定义里的链接是内置常量。`packages/domain` 导出 `isOfficialUrl(url)`：`new URL(url)` 解析失败为否；协议必须是 `https:`；不允许用户名、密码和非默认端口（`username`、`password` 为空且 `port` 为空）；主机名等于白名单中的某个域名，或以 `.` 加该域名结尾。白名单去掉冗余项后是：`canada.ca`、`laws-lois.justice.gc.ca`、`cic.gc.ca`（`ircc.canada.ca`、`www.canada.ca` 已被 `canada.ca` 覆盖；`eservices.cic.gc.ca` 被 `cic.gc.ca` 覆盖）。`evilcanada.ca`、`canada.ca.evil.com`、`http://`、`https://user@canada.ca` 都不通过。
- 卡片上的单条官方链接怎么取：`RuleDefinition` 新增可选字段 `guidanceLinks`：`{ prStatus: string }`（PR 规则指向 PRD 的 S9"理解 PR 身份"页，同时也在 `sourceLinks` 里），卡片读 `definition.guidanceLinks.prStatus`，不另写常量；入籍规则的"官方资料"链接取 `sourceLinks[0]`。
- 单元测试对规则定义里的每个链接（含 `guidanceLinks`）断言 `isOfficialUrl` 为真，并有上面的反例；组件测试断言卡片和面板里的 `<a>` 有 `target="_blank"` 和 `rel="noopener noreferrer"`。

## 7. 日志和隐私（NFR12.6）

- 计算失败、设置保存失败、证件读取失败只经 `logErrorCode(code)`，不传昵称、日期、天数、证件昵称或到期日；计算日期、结果和说明不写入网址、`localStorage` 或日志（计算日期是页面状态）。
- 测试：在失败路径上用 `vi.spyOn(console, 'error')` 收集输出，断言不含测试昵称、日期、证件昵称。

## 8. 网络（NFR1.5）

- 规则定义（版本、来源链接文字、核对日期、边界状态）打包在应用里，说明面板不请求任何外部资源；链接只在用户点击时才离开应用。
- Playwright：总览、说明面板展开、设置页加入 U1 的网络检查；断网端到端展开说明面板，规则版本、来源和核对日期仍显示（T14）。

## Sources

- `construction/u4-citizenship-results/nfr-requirements/security-requirements.md`、`tech-stack-decisions.md`
- `construction/u4-citizenship-results/functional-design/functional-spec.md`
- `packages/persistence/src/settingsRepository.ts`、`packages/domain/src/engine/rules.ts`

## Assumptions & Open Questions

None.
