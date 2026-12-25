# U6 u6-reports-backup — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR8、NFR12、NFR13）、`construction/u6-reports-backup/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C5、C6、C7、C8）、`aidlc/spaces/default/memory/project.md`。U1 至 U5、U7 的措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验、只经 `today()` 读日期、引擎和规划函数的调用点限制、导入文件的严格 UTF-8 解码）照常适用。

## 1. U6 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 恶意或畸形的备份文件 | 超大文件；不是 JSON；字段类型不对；`__proto__` 之类的键；关联指向不存在的记录；声称来自更新版本 | NFR2.21 |
| 恢复或重置留下半截数据 | 写到一半失败；恢复点没建成却已经清空 | NFR8.15、NFR8.16 |
| 恢复后数据和结果与备份前不同 | 字段丢失、关联错位、语言改变、结果不同 | NFR8.17 |
| 导入覆盖了恢复点或导致恢复点不一致 | 导入失败却留下恢复点；超出 3 个时删错 | NFR8.18 |
| 恢复和重置悄悄丢掉已损坏的行 | 恢复点只存校验通过的行，清空后损坏的行再也找不回 | NFR8.19 |
| 重置后应用不可用 | 清空了 `households`，新建第一个人失败 | NFR8.16 |
| 调用方绕过界面检查，或多个标签页同时写 | 直接调用 `replaceAll` 传入坏数据；另一个标签页在恢复后继续写旧数据 | NFR8.20、NFR8.21 |
| 敏感数据外泄 | 备份文件名带昵称；数据进网址、`localStorage` 或日志；重置后恢复点仍留着全家记录 | NFR3.10、NFR12.9 |
| 导出的 CSV 在表格软件里执行公式 | 备注、目的、昵称以 `=`、`+`、`-`、`@` 开头 | NFR2.22 |
| 报告被当作官方结论 | 打印后某页没有免责声明；"需要确认"时只看到天数 | NFR13.7 |
| 新增网络请求 | 打印或下载时加载外部资源 | NFR1.8 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR2.21 | 恢复文件只作为数据：`File.size` 大于 50 MB（52,428,800 字节）时不读取，`FILE_TOO_LARGE`（上限见 NFR7.7）；`File.arrayBuffer()` 加 `TextDecoder('utf-8', { fatal: true })` 解码，失败 `INVALID_FILE`；只用 `JSON.parse`（不传 reviver），不用 `eval`、`Function`；按规格第 3.1 节的顺序检查 `format`、`schemaVersion`（大于当前版本 `NEWER_BACKUP_VERSION`）、逐级升级、逐行严格 zod 校验（结构为 strict，多余字段拒绝，这样 `__proto__`、`constructor` 等键都被拒绝）、关联检查；任何一步不通过，什么都不写，也不建恢复点；错误列表最多 20 条，只含表名、序号、字段名和原因代码，不回显字段值 | 单元测试：50 MB 加 1 字节（断言没有调用 `arrayBuffer()`）、非 UTF-8、非 JSON、`format` 错、版本 5、版本 1、含 `__proto__` 键、多余字段、每种关联错误、超过 200 条计划；存储测试断言失败时数据和恢复点都不变 | NFR2、FR16.2、C7、PRD T-22 |
| NFR2.22 | CSV 导出防公式注入：任一单元格以 `=`、`+`、`-`、`@`、制表符、回车或 `'` 开头时前加一个 `'`；按 RFC 4180 给含逗号、引号、换行的单元格加引号并把引号写两遍；UTF-8 带 BOM；U7 导入只在"单引号后跟这些字符"时去掉一个单引号，两边对称 | 单元测试：每种开头字符、含逗号引号换行的单元格、中文；往返测试（规格 T12） | FR15.4、C8、PRD T-22 |
| NFR8.15 | `replaceAll` 是一个覆盖 13 张数据表和恢复点表的读写事务：先建 `before-restore` 恢复点并删掉超出的旧点，再清空，再写入；任何一步失败都抛出，Dexie 回滚全部，包括恢复点；成功提交后才发一条 `restore` 通知 | 存储测试：分别在建恢复点、清空、写入时注入失败，13 张表和恢复点表与恢复前逐项相等，没有通知 | FR16.2、AC7.2.4、NFR8 |
| NFR8.16 | `resetAll({ keepRestorePoint })` 同样是一个事务：按选项建 `before-reset` 恢复点或清空恢复点表，再清空 13 张表，然后写入一条新的 `Household`（新 id，`schemaVersion` 为当前版本，与 `db.ts` 的 `ensureHousehold` 写法相同）和一条默认设置。这一条更正功能规格第 6 节只写"默认设置"的地方：现在只有打开数据库时才建 Household，重置后不重新打开，缺了它新建第一个人会报 `CORRUPT_DATA`。失败整体回滚；取消（不调用）时数据不变；成功后发一条 `reset` 通知 | 存储测试：注入失败后数据不变；两种选项各自的恢复点结果；重置后不重开数据库，直接新建一个人成功；组件测试：对话框中途取消不调用 `resetAll`（PRD T-24） | FR18.3、AC7.5.2 |
| NFR8.17 | 往返一致（PRD T-21）：导出、重置、恢复之后，13 张表逐行逐字段相等（`settings` 与导出时写入文件的设置相等，含 `lastBackupAt`），每个人在同一评估日期的 PR 和入籍结果相等，界面语言相等；备份的迁移步骤是纯函数，每一步有测试，版本 2、3 的备份升级到 4 后能恢复 | 契约测试（存储层，fake-indexeddb）；端到端测试覆盖导出、重置、恢复后总览结果相同 | FR16.3、C7 |
| NFR8.18 | 恢复点：最多 3 个，按 `createdAt` 删最旧的；`importTrips` 在同一事务里先建 `before-import` 恢复点，导入失败时恢复点随事务回滚；恢复到某个点时，先把它的内容读进内存，再建新点和删旧点 | 存储测试：已有 3 个时再建一个；导入注入失败后恢复点数量不变；恢复到最旧的那个点 | 规格第 4 节、Q1、Q2 |
| NFR8.19 | 恢复点不丢数据：恢复点保存 13 张表的**原样行**（不做严格校验、不剔除损坏行），所以恢复和重置之前已经损坏的行也留在恢复点里，回到这个点时原样写回。这一条更正功能规格第 2 节"恢复点用导出同一个函数生成"：只有导出备份文件（和"下载为备份文件"）走剔除损坏行的路径，并提示条数。恢复到恢复点时只检查外层结构（每张表是数组、行有 `id`），不做逐行严格校验；恢复文件仍走 NFR2.21 的全部检查。恢复和重置的确认步骤里，如果本设备有无法读取的行，显示"本设备有 N 条记录无法读取，它们会原样留在恢复点里" | 存储测试：库里有一条损坏的出行，恢复一个备份后再恢复到 `before-restore` 点，损坏的行原样回来；重置后恢复到 `before-reset` 点同样；组件测试：确认步骤的提示 | NFR8、规格第 2、4 节 |
| NFR8.20 | 入口再校验：`replaceAll(payload, { source: 'file' })` 在事务开始前再用 `BackupFileSchema` 和关联检查校验一次（界面已检查过，这一次防止调用方绕过）；`source: 'restorePoint'` 时按 NFR8.19 只检查外层结构。数据库升级到版本 4 失败时，Dexie 回滚整个升级，原有数据不变，沿用 U1 的存储错误页 | 存储测试：直接调用 `replaceAll` 传入不合法的对象被拒绝，数据不变；版本 4 的升级函数抛错时，用版本 3 的数据库原样打开 | NFR8、C6 |
| NFR8.21 | 多标签页：`DataChanged` 只在本标签页内传递。恢复和重置的确认步骤提示"请先关闭其他打开 Resiva 的标签页"；其他标签页在刷新前显示旧数据，它们之后的写入可能与恢复后的数据混在一起，这一风险写进 `code-summary.md`，跨标签页通知不在 U6 做 | 组件测试：确认步骤显示提示 | NFR8 |
| NFR3.10 | 敏感数据：导出前提示未加密（AC7.1.1）；文件名只含日期，不含昵称；备份内容、恢复点和恢复中的文件内容不写入 `localStorage`、`sessionStorage`、网址；恢复点只在本设备的 IndexedDB，不进备份文件；重置选择"同时删除恢复点"时恢复点表清空；关闭恢复对话框后不再持有文件内容 | 组件测试：提示文字、文件名、关闭后状态清空；存储测试：重置两种选项的恢复点表内容；端到端：备份导出后 `localStorage` 不含记录内容 | NFR3、FR16.1、FR18.3 |
| NFR12.9 | 意外错误只用 `logErrorCode` 输出代码：新增 `BACKUP_EXPORT_FAILED`、`RESTORE_FAILED`、`RESET_FAILED`、`CSV_EXPORT_FAILED`、`REPORT_FAILED`；存储错误仍按已有的存储代码记录；检查结果（`FILE_TOO_LARGE`、`INVALID_FILE`、`NEWER_BACKUP_VERSION`、损坏行提示）只显示给用户，不记日志；不输出文件名、昵称、日期、字段值 | 组件测试断言失败路径的控制台输出只有这些代码；类型检查保证只用 `ErrorCode` 里的值 | NFR12 |
| NFR13.7 | 报告：每个打印页都有"不是 IRCC 官方表格，也不是法律意见"；任一所选规则为"需要确认"时每页有"未完成，不可作为结论"，并照常显示已确认和未知天数和缺失清单；报告、备份、恢复、重置、导出的文案中文不含"合格"，英文不含 `eligible`、`qualified`；隐私说明不承诺数据一定保留（不出现"一定保留""永久保存"、`guaranteed`） | 端到端 `page.pdf()` 多页报告每页含免责声明和未完成标记；文案词语检查测试 | FR15.2、FR15.3、FR18.1、NFR13 |
| NFR1.8 | U6 不新增网络请求：备份、CSV、恢复点下载都用 `Blob` 和对象网址（下载后撤销）；打印只用浏览器自带的 `window.print()`，打印样式不加载外部字体或图片；恢复文件在本地读取 | Playwright 请求记录覆盖报告页、导出、恢复、重置；断网下全部可用 | NFR1、FR18.4 |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR8、NFR12、NFR13
- `construction/u6-reports-backup/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C5、C6、C7、C8
- `aidlc/spaces/default/memory/project.md`

## Assumptions & Open Questions

None.
