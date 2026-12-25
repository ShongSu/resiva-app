## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-24T14:15:12Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/performance-design.md > 第 2 节 导出备份 第 2 步（toBackupPayload 的依赖剔除） | 设计声称自己导出的文件一定能通过恢复检查（security-design 第 2 节"下载为备份文件"），但剔除依赖时只处理了人、出行、计划三类。恢复检查（功能规格 3.1 第 6 项）还要求"只有一个 household，每个人的 householdId 指向它"以及"计划的 scenarioId 指向存在的记录"。库里 households 行或 scenarios 行损坏时，该行被剔除，其下的人员、计划行程和计划参与记录原样留在文件里，导出的文件在恢复时会被 INVALID_FILE 拒绝。这正是用户拿损坏数据库做备份的场景。设计也没写没有任何有效 household 或设置行时导出怎么办 | 把剔除规则写成完整的依赖闭包：household 损坏则整个导出拒绝并给出提示；scenario 损坏则剔除它的计划行程和计划参与记录；写明 settings 行损坏时的处理（用默认值并计数）。增加存储测试：分别让 households、scenarios、people、trips、plannedTrips 中的一行损坏，断言导出结果能通过 checkBackup | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/security-design.md > 第 2 节 恢复点原样保存（"列出恢复点时只读 id、createdAt、reason、counts，不把 tables 读进界面状态"） | IndexedDB 不能只读一条记录的部分字段。Dexie 的 toArray、get、each 都会把整条记录（含约 9 MB 的 tables）反序列化出来，所以每次打开设置页或收到 restore、reset、trip 通知后重读恢复点列表，都要克隆最多 3 条、共约 27 MB 的数据，在 4 倍降速下可能是秒级。设计里"不读 tables"无法实现，而且 MIGRATION_V4 的表结构一旦定下，之后再拆表就要再加一个迁移 | 在 MIGRATION_V4 里把元数据和内容分开：例如 restorePoints 只存 id、createdAt、reason、counts、schemaVersion，另建 restorePointData 表存 tables，两者同一事务写入、删除、清空；或写明用 orderBy('createdAt').primaryKeys() 加按需 get 的方案并给出列表耗时上限。同步更新事务表集、调用次数断言和重置时的 clear | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/performance-design.md > 第 6 节 打印样式（position: fixed 的页眉和页脚） | NFR13.7 要求每个打印页都有免责声明和"未完成"标记，设计的唯一机制是 position: fixed 的页眉页脚，并断言 Chromium、Firefox、WebKit 都会每页重复，但没有任何证据。验证只用 Playwright 的 page.pdf()，它只在 Chromium 里可用，Firefox 和 WebKit 没有任何验证。设计也没写固定元素放在哪里：@page 边距 16mm 时，固定元素默认落在内容区内，会盖住每页第一行表格，而逐页提取文本的测试发现不了遮挡 | 写明具体做法：把免责声明和标记同时放进 thead 或 tfoot 这类重复表头表尾，或写出固定元素的偏移，并预留不被遮挡的空间。增加不依赖 page.pdf() 的验证：三种浏览器的打印媒体截图或元素位置断言；对 Firefox 和 WebKit 无法验证的部分，写明降级办法（例如正文顶部和末尾各印一次，并在界面提示核对打印预览） | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/security-design.md > 第 2 节 "下载为备份文件" 与恢复点原样保存 | 恢复点 schemaVersion 低于当前版本时，设计只在"下载为备份文件"里写了先升级，从恢复点恢复（replaceAll 的 restorePoint 路径，performance-design 第 4 节）只检查外层结构就原样写回，没有升级也没有版本比较，旧格式行会直接写进新版本的表。另外 migrateBackup 处理的是备份文件形状（data.household 单个对象、data.settings 单个对象），而恢复点保存的是 13 张表的行数组（households 是数组），两者之间的转换没有说明；"13 张表逐行相等"与文件里 household、settings 是单个对象的差别也没有说明 | 写明 restorePoint 路径对低版本恢复点的处理（先转换再升级再写回，或在版本不符时拒绝并只允许下载），并写明表数组与备份 data 之间转换函数的位置和测试 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/logical-components.md > 应用刷新 一行 | 现有 App.tsx 的 settings、onboarding、currentPersonId 都是 ReadyApp 里只用初始值的 useState，只有 usePeopleList 在 restore、reset 时重读。设计只写"重读设置和人员，重新决定引导"，没有落到这些状态：重新 changeLanguage、applyTheme 和 writeCachedTheme、重置后把 onboarding 置为 true、currentPersonId 失效时重选、当前路由回到总览或引导，以及自己的 updateSettings 触发 settings 通知时如何避免重复刷新 | 在设计里列出 ReadyApp 的具体改法：新增订阅 restore、reset、settings 的刷新函数及它要更新的每个状态，并对应功能规格 3.4 的两条测试 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/security-design.md > 第 4 节 CSV 导出和导入的对称 | 往返并不完全对称：(1) 备注刚好 2,000 个字符且以防公式字符开头时，导出多出一个单引号变成 2,001 个字符，csvParser 在去引号之前按 IMPORT_MAX_CELL_LENGTH 判定，导入时报 TOO_LONG；(2) 以制表符或回车开头的单元格，unguardCell 之后现有代码还会 trim，开头的制表符被去掉，原文无法还原；往返测试只测 unguardCell(parse(escapeCell(x))) 而没有走完整的导入检查，发现不了这两点 | 写明单元格长度判定放在去引号之后，或把 2,000 的上限按导出后的长度放宽一位；写明 unguardCell 在 trim 之前执行且开头空白字符的取舍；往返测试改为经 validateImportRows 的整条路径，并加入这两个边界用例 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/traceability.json > NFR6.24 | 目标写的是"performance-design 第 4 节：U7 导入目标随恢复点修订为 4 秒"，但第 4 节没有 4 秒，也没有说明 U7 现有的 5,000 行导入测试（3 秒目标、5 秒粗上限）怎样改成 4 秒和 10 秒，只在第 4 节末尾写了 CI 上限 10 秒 | 在 performance-design 第 4 节补写：U7 的 NFR6.24 由 3 秒改为 4 秒（4 倍降速），U7 规模测试改为带恢复点运行并把粗上限改为 10 秒，列出需要修改的 U7 测试文件 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u6-reports-backup/nfr-design/security-design.md > 第 2 节 重置后可用 与 performance-design.md 第 4 节 resetAll | 两处对 resetAll 的参数说法不一致：security-design 说语言取"调用参数里的当前界面语言"，performance-design 和 NFR8.16 写的是 resetAll({ keepRestorePoint })，没有语言参数。另外 checkBackup.ts 被称为不用浏览器接口的纯函数，却要求"每 2,000 行让出一次"，没有说明让出的机制（生成器、回调还是异步迭代） | 统一 resetAll 的参数列表并写进接口；写明 checkBackup 的分段接口形态（例如返回每段步骤的生成器，由 useRestoreCheck 在段间 setTimeout(0)） | Resolved (reviewer) |

> R-01 Reviewer note: performance-design 第 2 节已写成完整依赖闭包：household 无有效记录时导出不可用；people、按人五张表、出行与参与记录、scenarios、plannedTrips、plannedParticipations 逐层剔除；settings 用 normalizeSettingsRow 或 defaultSettings；并加自检，不通过则不下载。

> R-02 Reviewer note: MIGRATION_V4 拆成 restorePoints 与 restorePointData 两张表，列表只读元数据；事务表集、调用次数、重置清空两张表在两份文档中一致。

> R-03 Reviewer note: 改用布局表格的 thead 与 tfoot 重复免责声明，占文档流位置；Chromium 用 page.pdf 逐页断言，Firefox 与 WebKit 只断言打印样式，实际效果列入 U8 人工走查，降级已写明。

> R-04 Reviewer note: restorePoint 路径按元数据 schemaVersion 先 migrateTables；dataToTables 与 tablesToData 负责表形状与 data 形状转换，并列入逻辑组件。

> R-05 Reviewer note: security-design 第 9 节列出 ReadyApp 的具体步骤（重读设置、语言与主题、引导、当前人员、导航）及组件测试。

> R-06 Reviewer note: 长度上限改为 2,001 且字段长度在 unguardCell 之后判定；先 trim 再 unguardCell；往返测试走 parseTripCsv 加 validateImportRows 完整路径。

> R-07 Reviewer note: performance-design 第 4 节写明 U7 导入目标改为 4 秒、粗上限 10 秒，并说明 U7 现有测试断言不变。

> R-08 Reviewer note: resetAll 参数统一为 keepRestorePoint 与 language；checkBackup 拆成同步纯函数，validateRows 用 cursor 与 budget 分段，由 useRestoreCheck 让出。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability | PASS（主机已运行，gaps 为空） | 追溯无缺口。 |

### Summary

先前的 8 个问题都已在设计中解决。我按代码路径追踪了导出、恢复、重置、导入、CSV 往返和打印报告，没有发现 Critical 或 Major 问题，开发者可以据此实现。
