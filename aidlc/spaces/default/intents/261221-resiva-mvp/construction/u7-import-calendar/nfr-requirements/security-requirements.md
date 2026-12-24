# U7 u7-import-calendar — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR8、NFR12、NFR13）、`construction/u7-import-calendar/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C2、C6、C8）、`aidlc/spaces/default/memory/project.md`。U1 至 U5 的措施（CSP、无外部请求、禁止 `dangerouslySetInnerHTML` 和 `console.log`、读写都用 zod 校验、只经 `today()` 读日期、引擎和规划函数的调用点限制）照常适用。

## 1. U7 新增的威胁

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 恶意或畸形的导入文件 | 超大文件把页面卡死；带公式、脚本或 HTML 的单元格；不闭合的引号让解析器一直读下去；非 UTF-8 的字节 | NFR2.18、NFR2.19 |
| 导入悄悄改坏或删除已有数据 | 导入一半失败，留下半截数据；导入覆盖或删除已有出行 | NFR8.12 |
| 预览与写入不一致 | 预览之后数据被另一个标签页改动，写入时没有再检查 | NFR8.13 |
| 原始文件被保存 | 文件内容写进存储、网址或日志 | NFR3.9、NFR12.8 |
| 日历把估算当事实 | 过期计划改变过去日子的状态；将来的日子显示为"在加拿大" | NFR8.14 |
| 泄露隐私 | 新增网络请求；检查错误的日志里带昵称或日期 | NFR1.7、NFR12.8 |

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR2.18 | 文件限制在读取前后都检查：`File.size` 大于 1,048,576 字节时不读取，直接 `FILE_TOO_LARGE`；读取用 `File.arrayBuffer()` 加 `new TextDecoder('utf-8', { fatal: true })`，不是有效 UTF-8 时解码抛错，报 `INVALID_FILE`（不用 `File.text()`，它会把非法字节换成替换字符而不报错）；开头的 BOM 去掉；只接受 `.csv` 扩展名 | 单元测试和组件测试：1 MB 加 1 字节（断言没有调用 `arrayBuffer()`）、含无效字节的文件、带和不带 BOM、其他扩展名 | NFR2、FR17 |
| NFR2.19 | CSV 内容只作为数据：解析器是自己写的纯函数（RFC 4180），逐个字符单遍扫描的状态机，不用正则表达式匹配整行或整个单元格（没有回溯），不用 `eval`、`Function`、`innerHTML`。规则：行尾接受 CRLF、LF 和单独的 CR；文本里出现 NUL 字符时整个文件 `INVALID_FILE`；不闭合的引号在文件末尾报 `INVALID_FILE`；数据行（不含空行）数到第 5,001 行时**立即停止解析**，报 `FILE_TOO_LARGE`；空行跳过不计数（1 MB 全是换行的文件也只做一遍线性扫描）；每个单元格最长 2,000 字符（超出时这一行报 `TOO_LONG`，继续读下一行），整行最多 50 个单元格（超出整个文件 `INVALID_FILE`）；单元格以 `=`、`+`、`-`、`@`、制表符、回车开头也只当文字保存，界面用 React 文本节点显示 | 单元测试：公式、`<script>`、不闭合的引号、单独 CR 行尾、NUL、超长单元格、超多列、1 MB 全空行（断言线性耗时）、第 5,001 行处提前停止（断言没有继续读后面的内容）；组件测试断言预览里的内容是文本而不是元素 | NFR2、C8 |
| NFR2.20 | 文件内重叠比较不能是两两比较：同一个人的行按离开日期排序后一次扫描（维护当前簇的最晚返回日），一个簇里有两行以上就全部标 `ROW_OVERLAP`，结果与功能规格第 3.3 节第 5 步相同，复杂度 O(n log n)；与已有出行的比较按人分组后同样排序扫描 | 单元测试：与两两比较的参考实现在 200 组随机数据上结果相同；5,000 行同一人的文件在 CI 的 Node 里少于 1 秒 | NFR2、NFR6 |
| NFR8.12 | 导入是一个读写事务：任何一组重新检查不通过或任何写入失败都抛出，让 Dexie 回滚整个事务；导入只新增出行，不修改或删除已有记录；提交后才发一条 `DataChanged`，失败时不发 | 存储测试：在第 3 组写入时注入失败，出行表和参与记录表与导入前逐项相等，没有通知；导入后已有记录逐项不变 | NFR8、FR17.2、AC3.9.3 |
| NFR8.13 | 确认时在事务里重新检查（功能规格第 4 节的 `STALE` 判定），任何一组不再通过就什么都不写，返回 `STALE`。批次标记的唯一性：`source` 没有索引，数据格式又不改，所以在事务里对 `tripParticipations` 做一次整表扫描（最多 20 人 × 1,000 次出行，约 20,000 行），收集已用的 `import:` 标记，碰撞时重新生成；这次扫描计入 NFR6.24 的写入耗时 | 存储测试：预览后归档一个人、新建一条重叠出行，确认返回 `STALE` 且数据不变；用注入的固定 id 生成器制造碰撞，断言重新生成 | FR17.2 |
| NFR3.9 | 原始文件、它的文本和解析结果只在内存里，导入完成、取消或关闭对话框后丢弃；不写入 IndexedDB、`localStorage`、网址；导入只写 `trips` 和 `tripParticipations`（`source` 为批次标记），不新建表，数据格式版本不变 | 存储测试：表名集合不变（13 张），导入后没有新表或新字段；组件测试：关闭对话框后不再持有文件内容的引用（状态被清空） | FR17.3、NFR3 |
| NFR8.14 | 日历的每日状态由 `normalizeDays` 计算：传 `knownThrough`、不传 `projection`；计划先裁剪到 `knownThrough` 之后再传入，过期计划不改变过去日子；`summarizeDays` 是纯函数；日历和月汇总不显示规则结论，也不出现"合格 / 不合格" | 单元测试（T12、T16、裁剪函数）；文案词语检查 | FR12、NFR13 |
| NFR12.8 | 检查和导入失败只用 `logErrorCode` 输出错误代码。`apps/web/src/lib/logErrorCode.ts` 的 `ErrorCode` 新增三个：`IMPORT_READ_FAILED`（读取或解码文件时的意外错误）、`IMPORT_FAILED`（`importTrips` 的意外错误，`StorageFailure` 仍按已有的存储代码记录）、`CALENDAR_FAILED`（日历读取或计算的意外错误）。文件过大、编码错误、行级错误是用户看得到的检查结果，不记日志。不输出昵称、日期、单元格内容、文件名；预览里显示的内容只在对话框里 | 组件测试断言失败路径的控制台输出只有这些代码；类型检查保证只用 `ErrorCode` 里的值；代码审阅 | NFR12 |
| NFR13.6 | 导入和日历的中英文文案（`import.*`、`calendar.*`）不暗示官方结论或结果保证：中文不含"合格"，英文不含 `eligible`、`qualified`；月汇总的范围说明（"月汇总按日历月统计；规则结果按五年窗口统计，两者范围不同"）始终显示 | 文案词语检查测试；组件测试断言范围说明存在 | NFR13、FR10.5 |
| NFR1.7 | U7 不新增任何网络请求：模板在应用内生成并用 `Blob` 和对象网址下载（下载后撤销对象网址）；文件读取在本地完成 | Playwright 请求记录覆盖导入和日历；断网下能导入和看日历 | NFR1 |

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR8、NFR12、NFR13
- `construction/u7-import-calendar/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`：C1、C2、C6、C8
- `aidlc/spaces/default/memory/project.md`

## Assumptions & Open Questions

None.
