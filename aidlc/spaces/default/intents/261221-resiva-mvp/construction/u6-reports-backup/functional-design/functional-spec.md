# U6 u6-reports-backup — 功能规格（Functional Spec）

依据：
- `inception/units-generation/unit-of-work.md`（U6 的负责范围）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：本单元实现 US6.1 至 US6.3、US7.1 至 US7.5
- `inception/requirements-analysis/requirements.md`：FR15、FR16、FR18
- `inception/domain-design/components.md`（DataPortability、AppSettings、ResidencyEngine）
- `inception/contract-design/contract-summary.md`（C5 设置、C6 跨组件事务、C7 备份格式、C8 CSV 列定义，含 U2、U5、U7 的写回）
- PRD 黄金场景 T-21、T-22、T-24
- U1 至 U5、U7 已建成的代码：本地数据库版本 3（13 张表）、`LocalSettings` 已有的 `backupReminderEnabled`、`backupReminderFrequencyDays?`、`lastBackupAt`；U1 的持久存储申请；U7 的 `importTrips` 和 CSV 解析器；报告页和设置页的占位
- 本阶段 `functional-design-questions.md` Q1 至 Q6

U6 是 `ui` 类型的单元，本阶段只产出本文件、`frontend-components.md` 和 `traceability.json`。

## 1. 范围

U6 做五件事：完整备份导出（US7.1）、从备份或恢复点恢复（US7.2）、本地数据的说明、备份提醒和重置（US7.3 至 US7.5）、CSV 出行清单导出和打印报告（US6.1 至 US6.3）。另外按 Q2 给 U7 的 CSV 导入补上"导入前恢复点"。

不在 U6 的内容：备份加密（MVP 不做，导出前提示未加密）；云同步；规则来源、安装、关于页（U8）。

## 2. 完整备份导出（US7.1，FR16.1）

- 设置的"备份和恢复"里有"导出完整备份"。点击后先弹出提示："备份文件未加密，包含全家的敏感记录，请妥善保管。"用户确认后才生成文件；取消则什么都不做。
- 文件内容按 C7（含 U5 写回）：`format: 'resiva-backup'`、`schemaVersion`、`exportedAt`、`appVersion`、`encrypted: false`、`data`（`household`、`people`、`statusPeriods`、`coveragePeriods`、`ruleExceptions`、`exclusionPeriods`、`documents`、`trips`、`tripParticipations`、`scenarios`、`plannedTrips`、`plannedParticipations`、`settings`）。恢复点、导入摘要和计算结果不放进备份。
- `schemaVersion` 等于本地数据格式版本。U6 新建恢复点表，本地版本升到 4（第 4 节），所以 U6 导出的备份是版本 4。
- 已归档的人员和他们的全部记录照样导出。
- 数据在一个只读事务里读出，保证各表互相一致。
- 每张表的行按存储层现有的读出方式处理，保证导出的文件能通过恢复时的严格校验：
  - `settings` 用设置存储的 `normalizeSettingsRow` 规范化后的值（与设置页读到的相同）；设置行不存在时用 `defaultSettings()`。
  - 其余表的行先用各自的 zod 结构严格校验。不通过的行（库里已损坏的行，现有界面读出时也会跳过它们）不导出，依赖它的行也一起不导出：被跳过的出行的参与记录、被跳过的人的全部记录、被跳过的计划的参与记录，以及因此没有参与记录的出行。这样导出的文件一定能通过第 3.1 节的关联检查。导出完成后提示"有 N 条记录无法读取，没有放进备份"（只显示给用户，不记日志）。
  - 恢复点的 `payload` 用同一个函数生成。
  - 还没有家庭记录（没有完成首次引导）时，"导出完整备份"不可用，说明"还没有可以备份的记录"。
- 导出时把 `exportedAt` 同时写进文件里 `settings.lastBackupAt`，导出后本地的 `lastBackupAt` 也设为同一个值。这样备份文件里的设置与导出后本设备的设置相同，恢复后提醒从这次导出算起。
- 文件名 `resiva-backup-YYYY-MM-DD.json`（设备当地日期），UTF-8，缩进两格，由浏览器下载；不联网。
- 文件生成并交给浏览器下载后，本地 `lastBackupAt` 设为 `exportedAt`（见上一条）。应用无法知道用户是否真的保存了文件，所以界面写"上次导出备份"，不写"上次保存"。
- 导出失败时显示错误，`lastBackupAt` 不变，记错误代码 `BACKUP_EXPORT_FAILED`。

## 3. 恢复（US7.2，FR16.2、FR16.3）

### 3.1 读取和检查

1. 用户在"备份和恢复"里点"从备份恢复"，选一个 `.json` 文件。
2. 文件大于 20 MB 时不读取，直接拒绝（`FILE_TOO_LARGE`）。
3. 读取用 `File.arrayBuffer()` 加严格 UTF-8 解码（同 U7）；解码失败或 `JSON.parse` 失败报 `INVALID_FILE`。
4. 依次检查，第一个不通过的就是拒绝原因，现有数据不变：
   1. 是对象，且 `format` 等于 `resiva-backup`，否则 `INVALID_FILE`。
   2. `schemaVersion` 是正整数，否则 `INVALID_FILE`。
   3. `schemaVersion` 大于本应用支持的版本时 `NEWER_BACKUP_VERSION`，说明"这个备份来自更新版本的 Resiva，请先更新应用"（PRD T-22）。
   4. `schemaVersion` 小于当前版本时，按第 3.2 节逐级升级到当前版本。
   5. 每张表的每一行用现有的 zod 结构严格校验（写入时的校验，不是读出时的宽松规范化）。有不通过的行时整个文件 `INVALID_FILE`，列出前 20 处问题（表名、第几条、字段、原因）。
   6. 关联检查：
      - `id` 在各自的表里不重复；
      - 只有一个 `household`，每个人的 `householdId` 指向它；
      - 身份、覆盖、例外、排除期、证件、参与记录的 `profileId` 都指向存在的人；
      - 参与记录的 `tripId` 指向存在的出行，每条出行至少有一条参与记录；
      - 计划参与记录的 `plannedTripId`、计划的 `scenarioId` 指向存在的记录；
      - 计划不超过 200 条（U5 写回）；
      - `settings.id` 为 `local`。
      任何一项不通过就是 `INVALID_FILE`，列出原因。
   7. 同一个人的实际出行互相重叠（用 `tripsOverlap`）时报"冲突"，**不阻止恢复**，在预览里列出。手动录入时不允许重叠，所以正常备份里不会有这种情况；恢复照原样写入，用户可以之后再改。
5. 检查都是纯函数（`packages/persistence/src/backup/`），不读写数据库。

### 3.2 旧版本升级

- 备份的迁移步骤是纯函数，放在 `packages/persistence/src/migrations/backup.ts`，每一步把 `data` 从版本 n 升到 n+1，与本地数据库的升级一一对应（C7）：
  - 2 → 3：加入空的 `scenarios`、`plannedTrips`、`plannedParticipations`。
  - 3 → 4：`data` 不变（版本 4 只在本地加了恢复点表，恢复点不进备份），只改版本号。
  - 版本 1 的备份不存在（备份从 U6 开始，最早就是本地版本），遇到时按 `INVALID_FILE` 拒绝，说明"不支持的备份版本"。
- 每一步都把 `household` 和 `settings` 的 `schemaVersion` 一起改为新版本。

### 3.3 预览和确认（AC7.2.1）

- 预览显示：备份的导出时间和应用版本；备份里的人数（含已归档）、出行数、计划数；现有数据的人数、出行数、计划数；"恢复会用备份**替换**本设备上的全部记录，现有记录会先存为一个恢复点"；冲突（第 3.1 节第 7 步）列表。
- 检查不通过时不显示"恢复"按钮，只显示原因和"关闭"。
- "取消"或关闭对话框不写任何数据（AC7.2.1）。
- 确认后调用 `replaceAll(payload)`（第 3.4 节）。写入中对话框不可关闭，按钮不可再点。

### 3.4 写入（AC7.2.2 至 AC7.2.4）

- `DataTransaction.replaceAll(payload)` 用一个读写事务覆盖全部 13 张数据表和恢复点表：
  1. 读出当前全部数据，作为一个恢复点写入（原因 `before-restore`），并按第 4 节只保留最近 3 个（AC7.2.4）。
  2. 清空 13 张数据表。
  3. 写入备份的全部记录（每张表一次 `bulkAdd`）。
  4. 任何一步失败都抛出，Dexie 回滚整个事务，数据和恢复点都回到恢复前；事务外返回存储错误。
- 恢复后的设置就是备份里的设置（含语言、外观、安全余量、提醒设置和 `lastBackupAt`），这样 T-21 的"语言一致"成立。`onboardingCompleted` 也照备份。
- 事务提交后发一条 `DataChanged`，kind 为 `restore`，`profileIds` 为恢复前和恢复后全部人员的并集。总览、出行、计划、日历随之重读。
- **应用层刷新**：现在 `App.tsx` 只在启动时读一次设置，`onboarding` 也只在启动时算出，`usePeopleList` 在 `restore`、`reset` 时只重读人员。U6 改为：`App` 订阅 `DataChanged`，kind 为 `restore`、`reset` 或 `settings` 时重新读取设置和人员，重新应用语言和外观，并按新的 `onboardingCompleted` 重新决定显示引导还是主界面；当前路由回到总览（恢复）或引导（重置）。组件测试和端到端测试覆盖"恢复后语言变为备份里的语言""重置后回到引导"。
- 恢复成功后显示"已恢复 N 个人、M 条出行"，并提示可以在恢复点里回到恢复前。
- 恢复失败时显示保存失败，数据不变，记 `RESTORE_FAILED`。
- **一致性（T-21）**：备份、重置、再恢复之后，13 张表的每一行与备份前逐项相等，语言相同，每个人在同一评估日期的 PR 和入籍结果相同。这一条是契约测试。

## 4. 恢复点（Q1 选 A，Q2 选 A）

- 新表 `restorePoints`（本地数据库版本 4，索引 `id, createdAt`）。每条：`{ id, createdAt, reason: 'before-restore' | 'before-reset' | 'before-import', counts: { people, trips, plannedTrips }, payload }`，`payload` 就是一份 C7 备份对象（同一版本）。
- 升级到版本 4 只建这张空表，并把 `households` 和 `settings` 的 `schemaVersion` 改为 4，不动其他数据。
- 只保留最近 3 个：每次新建恢复点时，在同一个事务里删掉超出的最旧的。
- 恢复点只在本设备，不进备份文件，不随恢复或重置被覆盖（第 6 节说明重置时的例外）。
- 设置的"备份和恢复"里列出恢复点（时间、原因、人数和出行数），最新的在最上面。每个有两个操作：
  - **恢复到这个点**：读出它的 `payload`，走第 3.3、3.4 节同样的预览、确认和写入（写入前会再建一个 `before-restore` 恢复点；要恢复的那个点的内容在事务开始时已经读进内存，所以即使它因为超出 3 个被删掉，恢复也照常完成）。
  - **下载为备份文件**：把 `payload` 原样下载为 `resiva-backup-…json`；不改 `lastBackupAt`（这不是当前数据的备份）。
- **导入前恢复点（Q2）**：U7 的 `importTrips` 在同一个事务里，先建一个 `before-import` 恢复点，再写入出行；事务表集扩大到全部数据表和恢复点表。导入结果的提示改为"导入前的记录已存为恢复点，可以在设置的'备份和恢复'里回到导入前"。

## 5. 本地数据说明和备份提醒（US7.3、US7.4，FR18.1、FR18.2）

### 5.1 隐私和本地数据

- 设置里的"隐私和本地数据"一节：
  - 说明"你的记录只保存在这台设备的这个浏览器里，不会发送到任何服务器"（FR18.4）。
  - 列出可能丢失数据的四种情况：清除网站数据、使用无痕模式、卸载浏览器或应用、更换网址（AC7.3.1）。
  - 显示 U1 已有的持久存储状态；文字不承诺数据一定会保留（AC7.3.2）。
  - "重置所有数据"入口（第 6 节）。
- U1 已在首次保存数据时申请持久存储，U6 不改这部分。

### 5.2 备份提醒（Q3 选 A）

- "备份和恢复"一节显示"上次导出备份：<日期时间>"，从未导出时显示"从未备份"（AC7.4.1）。
- "开启备份提醒"开关，默认关闭。开启后显示频率选择：7 天、30 天、90 天，默认 30 天（存入已有的 `backupReminderFrequencyDays`）。
- `LocalSettings` 新增两个可选字段：
  - `backupReminderEnabledAt`：最近一次打开开关的时间；
  - `backupReminderDismissedAt`：最近一次关闭总览上那条提醒的时间。
  关闭开关时两者都清空。
- 是否显示提醒，按设备当地日期判断（纯函数 `isBackupReminderDue(settings, today)`）：
  - 起点 = `lastBackupAt` 的日期，没有时用 `backupReminderEnabledAt` 的日期；
  - 当 今天 ≥ 起点 + 频率天数，并且（没有关闭过，或 今天 ≥ `backupReminderDismissedAt` 的日期 + 频率天数）时显示。
  - 开关关闭时永远不显示（AC7.4.1）。
- 提醒显示在总览顶部，文字"已经 N 天没有导出备份了"（从未备份时"还没有导出过备份"），有"导出备份"（跳到设置的备份一节）和"关闭"两个按钮。导出备份后 `lastBackupAt` 更新，提醒自然消失。

## 6. 重置所有数据（US7.5，FR18.3；Q6 选 A）

- "重置所有数据"打开确认对话框：
  1. 先写明会删除什么（全部人员、身份、出行、计划、设置），并建议先导出备份，提供"先导出备份"按钮（走第 2 节）。
  2. 输入框：中文界面要求输入"重置"，英文界面要求输入 `RESET`；去掉首尾空格后完全一致时"重置"按钮才可用。
  3. 选项"同时删除本设备上的恢复点"，默认不勾选：
     - 不勾选：重置前自动建一个 `before-reset` 恢复点，之后可以在设置里恢复；
     - 勾选：删除全部恢复点，不再建新的，之后无法撤销（给要彻底清除隐私数据的人）。
  4. "取消"在任何时候都可用，取消后数据不变（AC7.5.2、PRD T-24）。
- 确认后调用 `resetAll({ keepRestorePoint })`：一个读写事务，按选项建恢复点或清空恢复点，再清空 13 张数据表，写入一条默认设置（语言保留当前界面语言，`onboardingCompleted: false`）；失败时整体回滚，记 `RESET_FAILED`。
- 成功后发一条 `DataChanged`（kind `reset`），应用回到首次使用引导。

## 7. CSV 出行清单导出（US6.1，FR15.1、FR15.4；Q5 选 A）

- 报告页的"导出出行清单"：
  - 人员：一个人，或"全家"（全部未归档的人；已归档的人可以单独选）。
  - 日期范围：默认最近五年（今天往前五年的同一天到今天）；开始不能晚于结束。
- 包含与范围有交集的实际出行：离开日期不晚于范围结束，并且返回日期不早于范围开始，或者还在进行中。出行本身的日期不裁剪。计划不导出。
- 每个参与人的每次出行一行（共享出行每人一行），按昵称、离开日期、返回日期排序。
- 列和写法按 C8，与 U7 导入相同，所以导出的文件可以原样再导入：
  - 列 `person,departure_date,return_date,destinations,purpose,notes,status`，固定英文列名；
  - 进行中的出行 `return_date` 留空，`status` 为 `ongoing`，其余为 `actual`；
  - 目的地用 `;` 连接；
  - UTF-8 带 BOM、CRLF 行尾、RFC 4180 转义；
  - 以 `=`、`+`、`-`、`@`、制表符、回车或单引号 `'` 开头的单元格前加一个单引号（PRD T-22、AC6.1.2）。以单引号开头的单元格也加，这样导入时去掉一个单引号后能还原原文。
- **往返（与 U7 导入对称）**：U7 现在只对 `notes` 无条件去掉开头的一个单引号，`person` 和 `purpose` 不去掉。U6 把 U7 的这条规则改为与导出对称：`person`、`purpose`、`notes` 三列，当单元格以单引号开头、且第二个字符是 `=`、`+`、`-`、`@`、制表符、回车或单引号时，去掉开头的这一个单引号；其他情况原样保留（所以用户手写的 `'abc` 不再被改成 `abc`）。日期、`destinations`、`status` 列的合法值不会以这些字符开头，不受影响。这条改动写进 U7 的 `validateImport.ts` 和它的测试，并写回 C8。
- 导出的文件可以原样再导入的前提是：导入时这些人都存在且未归档。"全家"只含未归档的人；单独选已归档的人导出时，按钮旁说明"已归档的人导出的行，再导入时会被跳过（需先恢复为未归档）"。
- 文件名 `resiva-trips-<范围开始>-<范围结束>.csv`。断网可用（AC6.1.1）。
- 范围内没有出行时，按钮旁说明"这个范围内没有出行"，仍可导出只含表头的文件。
- 生成文件的函数 `buildTripCsv(rows)` 是 `packages/domain` 的纯函数，和 U7 的解析器放在一起。

## 8. 打印计算报告（US6.2、US6.3，FR15.1 至 FR15.3；Q4 选 A）

### 8.1 选择

- 报告页的"计算报告"：选一个人；规则选 PR、入籍或两者（默认两者）；评估日期默认今天，可以选别的日期（与总览的计算日期规则相同）。
- 点"打印或存为 PDF"调用浏览器的打印（`window.print()`），用户在打印对话框里选打印机或"存为 PDF"。不引入 PDF 库，断网可用。

### 8.2 内容

报告分两部分，顺序固定：

1. **事实清单**：
   - 人员昵称、开始记录日期、身份区间、覆盖区间、规则例外和排除期；
   - 报告涉及的日期范围（所选规则窗口的并集）内的实际出行：离开、返回、目的地、目的、备注。
2. **规则结果**：每条所选规则一节，内容为：
   - 状态和天数（已计入天数、未知天数、要求天数）；
   - 窗口日期；
   - 规则版本、来源、核对日期；
   - 警告和计算假设；
   - 入籍的折算和封顶说明（沿用 U4 的说明面板内容）。

- 报告顶部写生成时间、评估日期和"由 Resiva 生成"。
- **每页**都印"不是 IRCC 官方表格，也不是法律意见"（AC6.2.2）。打印样式里用页眉页脚重复，屏幕预览里在顶部和底部各显示一次。
- 任一条所选规则的结果为"需要确认"时：
  - 每页醒目印"未完成，不可作为结论"（AC6.3.1）；
  - 照常显示已确认天数和未知天数，与屏幕上隐藏天数的做法有意不同（FR15.3）；
  - 附上缺失的信息清单。
- 结果为"无法计算"时也照常出报告，写明原因。
- 文案不出现"合格 / 不合格"（FR10.5），只用规则结果的标准说法。

### 8.3 计算从哪里来

- 报告的规则结果必须和总览用同一套计算。只有 `CalculationProvider.tsx` 能调用 `evaluate*`（ESLint 规则）。所以 U6 在 `CalculationProvider` 上新增一个方法：

  ```ts
  computeReport(profileId: Id, evaluationDate: IsoDate, rules: ReadonlyArray<'pr' | 'citizenship'>):
    Promise<Result<{ snapshot: PersonSnapshot; results: ReadonlyArray<{ rule: 'pr' | 'citizenship'; result: EvaluationResult }> }>>
  ```

  它用和总览相同的方式读取此人的快照（`getPersonSnapshot`），用相同的设置（安全余量、规则版本）计算，返回快照和每条规则的结果（结果里已有说明面板用的版本、来源、核对日期、警告、假设和缺失信息）。报告页通过 context 调用它，不直接调用计算函数，也不自己读快照。
- 报告的日期范围、事实清单的筛选是 `packages/domain` 的纯函数 `buildReportFacts(snapshot, results)`，不重新判断规则。

## 9. 错误代码和日志

- `apps/web/src/lib/logErrorCode.ts` 的 `ErrorCode` 新增 `BACKUP_EXPORT_FAILED`、`RESTORE_FAILED`、`RESET_FAILED`、`CSV_EXPORT_FAILED`、`REPORT_FAILED`。只在意外错误时记录，只记代码，不记文件内容、昵称或日期。
- 备份检查的拒绝原因（`FILE_TOO_LARGE`、`INVALID_FILE`、`NEWER_BACKUP_VERSION`）是检查结果，只显示给用户，不记日志。这三个代码已经在 `DOMAIN_ERROR_CODES` 里，不新增。

## 10. 契约和接口的改动

| 项 | 内容 |
|---|---|
| C5 `LocalSettings` | 新增可选 `backupReminderEnabledAt`、`backupReminderDismissedAt`（日期时间）；`backupReminderFrequencyDays` 限定为 7、30、90，读出时缺省或不合法按 30 |
| C6 `DataTransaction` | `replaceAll(payload: BackupPayload): Promise<Result<RestoreSummary>>`；`resetAll(options: { keepRestorePoint: boolean }): Promise<Result<void>>`（草案无参数，更正）；`createRestorePoint(reason)` 改为内部函数，只在这三个方法的事务里调用；新增 `listRestorePoints(): Promise<Result<RestorePointSummary[]>>`、`getRestorePoint(id): Promise<Result<BackupPayload>>`；`importTrips` 在事务里先建 `before-import` 恢复点 |
| C7 备份格式 | U6 导出版本 4；迁移 2 → 3、3 → 4 写在 `migrations/backup.ts`；版本 1 拒绝；恢复用写入时的严格校验加第 3.1 节的关联检查；`notIncluded` 不变 |
| 本地数据库 | 版本 4，新增 `restorePoints`（`id, createdAt`）；`MIGRATION_V4` 只建表并改 `schemaVersion` |
| C3 通知 | 新增 kind `restore`、`reset` |
| C2 / 计算 | `CalculationProvider` 新增 `computeReport`；新增纯函数 `buildTripCsv`、`buildReportFacts`、`isBackupReminderDue` |
| 错误代码 | `DOMAIN_ERROR_CODES` 不变（已有 `NEWER_BACKUP_VERSION`）；日志代码见第 9 节 |
| C8 / U7 导入 | 导出对以单引号开头的单元格也加单引号；导入对 `person`、`purpose`、`notes` 只在"单引号后跟防公式字符或单引号"时去掉一个单引号（取代 U7 对 `notes` 的无条件去掉） |
| 应用层 | `App` 在 `restore`、`reset`、`settings` 通知时重读设置和人员，重新决定引导或主界面 |

契约文档要写回以上各项。

## 11. 规则摘要

| 编号 | 规则 | 来源 |
|---|---|---|
| R1 | 导出备份前提示未加密；备份包含 C7 列出的全部表和设置，带版本号；导出后更新上次备份时间 | FR16.1、AC7.1.1、AC7.1.2 |
| R2 | 恢复前严格检查格式、版本、每一行和关联；更新版本的备份拒绝；旧版本逐级升级 | FR16.2、T-22 |
| R3 | 恢复前预览人数、出行数、错误和冲突，可以取消，取消不写数据 | AC7.2.1 |
| R4 | 恢复是一个整体事务：先建恢复点，再整体替换；失败整体回滚 | FR16.2、AC7.2.4、NFR8 |
| R5 | 备份、清空、再恢复后，记录、语言和计算结果与备份前一致 | FR16.3、T-21 |
| R6 | 只保留最近 3 个恢复点，可以恢复到任一个或下载；导入前也建恢复点 | Q1、Q2 |
| R7 | 设置里始终显示上次导出备份时间；提醒默认关闭，开启后按 7、30、90 天提醒，可以关掉一个周期 | FR18.2、Q3 |
| R8 | 说明数据只在本设备和四种丢失情况，不承诺一定保留 | FR18.1、AC7.3.1、AC7.3.2 |
| R9 | 重置要输入与界面语言对应的确认文字，先提示备份，可以取消；默认先建恢复点，可选同时删除恢复点 | FR18.3、AC7.5.1、AC7.5.2、Q6 |
| R10 | CSV 导出按 C8，UTF-8 带 BOM，防公式注入（含以单引号开头的单元格）；U7 导入按对称规则去掉一个单引号，未归档人员的出行可原样再导入 | FR15.4、AC6.1.1、AC6.1.2、Q5 |
| R11 | 报告分开事实清单和规则结果，含版本、来源、核对日期、警告和假设；每页印免责声明；"需要确认"时每页印"未完成"并照常显示天数 | FR15.2、FR15.3、AC6.2.1、AC6.2.2、AC6.3.1 |
| R12 | 报告结果与总览用同一套计算，只经 `CalculationProvider` | NFR10、C2 |
| R13 | 文案不出现"合格 / 不合格" | FR10.5 |

## 12. 黄金和关键测试场景

只用虚构人物，日期写死。共同前提：今天 2026-06-01。人员 Test Mom（开始记录 2020-01-01，PR 自 2020-01-01，有出行、身份、覆盖、证件）、Test Dad（有一次共享出行和一条计划）、一个已归档的人。

| # | 场景 | 期望 | 依据 |
|---|---|---|---|
| T1 | 导出备份 | 先出现未加密提示；取消不生成文件；确认后文件含 C7 的全部表（含 `plannedTrips`）、`schemaVersion` 4、`encrypted: false`；`lastBackupAt` 更新 | AC7.1.1、AC7.1.2 |
| T2（PRD T-21） | 备份、重置、再恢复 | 13 张表逐行相等；语言相同；Mom 和 Dad 在 2026-06-01 的 PR 和入籍结果相同 | AC7.2.2、R5 |
| T3（PRD T-22） | 恢复一个 `schemaVersion` 5 的备份；恢复一个 `format` 不对的文件；恢复一个参与记录指向不存在出行的文件 | 分别 `NEWER_BACKUP_VERSION`、`INVALID_FILE`、`INVALID_FILE` 并说明原因；现有数据不变；没有新恢复点 | AC7.2.3、R2 |
| T4 | 恢复一个版本 2 和一个版本 3 的备份 | 升级到 4 后恢复成功；计划表为空（版本 2）或照原样（版本 3） | R2 |
| T5 | 恢复预览后取消 | 数据不变，没有新恢复点 | AC7.2.1 |
| T6 | 恢复写入时注入失败 | 数据和恢复点都与恢复前相同 | R4 |
| T7 | 已有 3 个恢复点时再恢复一次 | 新建 `before-restore`，最旧的被删除，仍是 3 个；恢复到最旧的那个点时恢复照常完成 | R6 |
| T8 | 导入 CSV | 写入前多一个 `before-import` 恢复点；导入失败时恢复点也不留下 | Q2 |
| T9 | 备份提醒：关闭；开启且从未备份；开启、30 天前备份；关闭提醒后 10 天；关闭提醒后 30 天 | 不显示；开启后第 30 天才显示；显示；不显示；显示 | AC7.4.1、AC7.4.2、R7 |
| T10（PRD T-24） | 重置：确认文字不一致；中途取消；英文界面输入 `RESET` 确认；勾选"同时删除恢复点"确认 | 按钮不可用；数据不变；数据清空并有 `before-reset` 恢复点，回到引导；数据清空且没有恢复点 | AC7.5.1、AC7.5.2、R9 |
| T11（PRD T-22） | 导出 CSV：备注以 `=` 开头、目的地中文备注、共享出行、进行中出行、范围边界 | 单元格以 `'=` 开头；BOM；共享出行两行；进行中 `return_date` 为空；与范围有交集的出行都在 | AC6.1.1、AC6.1.2、R10 |
| T12 | 导出的 CSV 再用 U7 导入到一个清空后的家庭（同样的人员，都未归档）；其中 `purpose` 为 `-work`、备注为 `'abc` 和 `=SUM(A1)`、昵称以 `@` 开头 | 预览全部为有效行，导入后每条出行的字段与导出前逐项相同 | R10 |
| T18 | 恢复一个语言为英文、引导已完成的备份到中文界面；重置 | 恢复后界面变为英文并显示总览；重置后显示首次引导 | R5、R9 |
| T19 | 库里有一条损坏的出行行，导出备份再恢复 | 导出提示 1 条无法读取；文件通过检查并恢复成功；损坏的出行和它的参与记录不在其中 | R1、R2 |
| T13 | 打印报告：结果完整 | 事实清单在前、规则结果在后；有版本、来源、核对日期、警告、假设；每页有免责声明 | AC6.2.1、AC6.2.2 |
| T14 | 打印报告：入籍结果为"需要确认" | 每页印"未完成，不可作为结论"；显示已确认和未知天数和缺失清单 | AC6.3.1 |
| T15 | 报告结果与总览同一评估日期的结果 | 逐项相同 | R12 |
| T16 | 隐私和本地数据 | 列出四种情况；显示持久存储状态；文字不含"一定保留" | AC7.3.1、AC7.3.2 |
| T17 | 报告、备份、恢复、重置、导出的中英文文案 | 不含"合格"、`eligible`、`qualified` | R13 |

## Sources

- Workflow-selected scope: mvp
- [desc] 本地、无后端、双语的加拿大 PR 居住义务和入籍实际居住追踪
- `inception/units-generation/unit-of-work.md`（U6）和 `unit-of-work-story-map.md`
- `inception/user-stories/stories.md`：US6.1 至 US6.3、US7.1 至 US7.5 及其验收标准
- `inception/requirements-analysis/requirements.md`：FR15、FR16、FR18
- `inception/domain-design/components.md`：DataPortability、AppSettings、ResidencyEngine
- `inception/contract-design/contract-summary.md`：C2、C3、C5、C6、C7、C8
- `docs/requirements/resiva-prd-v1.0.md`：T-21、T-22、T-24
- [Q1] 保留最近 3 个恢复点，可以恢复或下载；[Q2] 导入前也建恢复点；[Q3] 提醒可选 7、30、90 天，默认 30 天，可以关掉一个周期；[Q4] 一个人、可选规则和评估日期，用浏览器打印；[Q5] 一个人或全家、日期范围、每人一行、只导出实际出行；[Q6] 确认文字按界面语言

## Assumptions & Open Questions

None.
