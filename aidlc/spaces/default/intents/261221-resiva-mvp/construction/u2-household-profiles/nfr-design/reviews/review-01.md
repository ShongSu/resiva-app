## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 审阅指令没有给出 `Date for this review:` 行，因此未填写日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/traceability.json > upstream_ids 和 coverage | 本单元的非功能要求有 19 条 NFRx.y，其中 tech-stack-decisions.md 里的 NFR4.2、NFR8.2、NFR8.3、NFR10.3、NFR11.2、NFR13.2、NFR14.2 这 7 条在 traceability.json 里一行都没有。performance-design.md 第 4 至 8 节其实写了它们的设计，但追溯文件看不出来，以后也就查不出这几条有没有被覆盖。另外 NFR6.1、NFR6.5 是 U1 的编号，只因为 performance-requirements.md 的说明里提到"NFR6.1 至 NFR6.5"才被列进来，NFR6.2 至 NFR6.4 却没有，说明这份清单是按文字抽出来的，不完整 | 把上面 7 条加进 upstream_ids 和 coverage，target 分别指向 performance-design.md 第 6 节（NFR4.2）、第 5 节（NFR8.2）、第 4 节（NFR8.3）、第 8 节（NFR10.3、NFR13.2、NFR14.2）、第 7 节（NFR11.2）。如果引擎生成的清单不包括 tech-stack-decisions.md，就手工补上。NFR6.1、NFR6.5 两行要么删除，要么改成一行说明"U1 的 NFR6.1 至 NFR6.5 照常适用"，不要只列其中两条 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/performance-design.md > 第 7 节 文案（NFR11.2，审阅 R-02） | 上一阶段审阅 R-02 只处理了一半，而且有一处做不出来。(1) i18next 按语言的复数规则查键：英文查 `_one` 和 `_other`，中文只查 `_other`。设计写"中文只有一种形式"，没有说中文的键名是 `delete.statusPeriods_other` 还是不带后缀的 `delete.statusPeriods`。不论哪一种，英文都比中文多出 `_one` 键，U1 已有的"两套文案的键一致"测试会失败，和本节新加的测试互相冲突，开发者只能自己猜怎么改。(2) 例子 `"与 {{period}} 重叠"` 里的 period 本身是"类别，起止日期"，如果在代码里先拼好再传进来，等于还是在拼接片段；"PR，2021-03-01 起，至今"、空档行"… 至 … 无身份记录"、"其中 M 次出行只有他一人"这些句子怎么组成，没有写。(3) R-02 要求的输出测试（en-CA 和 zh-Hans、数量 1 和 2 检查整句）没有写，只检查了键是否存在 | 写明中文复数键的写法（建议中文也写 `_one` 和 `_other` 两个键，内容可以相同；或者把 U1 的键一致测试改为比较去掉复数后缀之后的键集合），并说明 U1 的测试怎么改。写明带区间的句子用整句模板，例如 `"status.overlapWith": "与 {{category}}（{{from}} 至 {{to}}）重叠"`，类别名先用自己的翻译键取出，不在代码里拼"类别，起止"；"至今"、空档行、"M 次出行只有他一人"各给一个整句键。再加一个测试：对删除确认框和重叠提示，分别用两种语言、数量 1 和 2 渲染，断言整句文字 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/security-design.md > 第 3 节 敏感记录的明文存储（审阅 R-01） | R-01 的内容已经落实：两个分组顶部有"没有加密、请开启锁屏"的说明，备注和昵称都有"不要填写证件号"的提示，备份警告交给 U6。但这些说明没有任何测试，也没有要求编号或追溯行，代码生成时容易漏掉其中一种语言 | 在本节加一条验证：组件测试在 en-CA 和 zh-Hans 下打开"特殊情况"和"证件"分组，断言说明文字存在，并断言每个备注输入框和证件昵称输入框都有提示文字。在 traceability.json 的 NFR3.5 行或新加的一行里指向这一节 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/security-design.md > 第 1 节 删除确认（NFR3.3） | 设计写"如果实际数量与预览不同，成功提示里显示实际数量，不会悄悄多删或少删"。这句话不成立：用户确认的是 12 条，实际删了 13 条，删完才告诉他，这仍然是没经过确认的删除。另外 NFR3.3 要求确认框写"建议先备份"、取消时数据不变，这一节没有提到（functional-spec T12、T13 有） | 二选一并写明：界面把预览结果传给删除，`deletePerson` 在事务里重新统计，与预览不同就不删除，返回一个代码让确认框刷新数量再确认；或者把"另一个窗口同时改动"明确记为单人使用下接受的风险，删掉"不会悄悄多删"这句话。同时在本节补上"建议先备份"文字和取消后数据不变（T12、T13） | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/security-design.md > 第 2 节 删除彻底（NFR3.4） | 第 1 步先删掉他的全部出行参与记录，第 2 步再"对他参加过的每次出行"检查其他参与人，可这时已经查不到他参加过哪些出行了。按字面顺序实现会漏删只有他一人的出行（T11） | 在第 1 步之前加一步：先用 `tripParticipations` 的 `profileId` 索引取出他参加过的出行 id 列表，第 2 步对这个列表逐一检查 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/security-design.md > 第 5 节 归档规则在存储层执行（NFR2.9） | 要在 `saveTrip` 和 `applyTripChange` 的写入事务里读取参与人的 `archived`，事务就必须包含 people 表。U1 这两个方法的事务大概只包含 trips 和 tripParticipations，Dexie 在事务里访问没有声明的表会直接报错 | 写明 U2 把 people 表加进这两个方法的事务范围，并说明 V10 检查在任何写入之前执行，返回 `PERSON_ARCHIVED` 时事务里没有写入 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/security-design.md > 第 6 节 日志（NFR12.4） | 自动检查只覆盖删除失败和校验失败两条路径，NFR12.4 和上一阶段 R-11 都包括归档失败 | 加上归档失败（`setArchived` 抛出 `StorageFailure`）这一条路径 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/performance-design.md > 第 2 节 重叠检查（NFR7.2） | NFR7.2 的规模是 50 段身份区间、50 段例外和排除期、20 个证件，并要求列表照常显示；设计只测 50 段区间的重叠结果，例外、排除期和证件列表没有覆盖。上游 NFR7 的 20 人、每人 1,000 次出行（上一阶段 R-05）也没有对应的设计 | 测试数据改为完整的 50 段身份、50 段例外和排除期、20 个证件，断言全部显示且排序正确。再加一个存储测试：20 人、每人 1,000 次出行，删除其中一人后，其余 19 人的数据不变 | New |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/performance-design.md > 第 1 节 查询（NFR6.7） | 删除预览要对他参加的每次出行各做一次 `tripId` 计数，1,000 次出行就是 1,000 次查询，能否少于 500 ms 没有依据 | 改为一次查询：用 `where('tripId').anyOf(tripIds)` 取出这些出行的全部参与记录，在内存里按出行分组计数；或者说明 1,000 次计数的预估耗时，并在 U8 实测 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-design/performance-design.md > 第 4 节 数据格式升级（NFR8.3） | 多窗口阻塞时的行为写清楚了，但测试只有单连接升级（T22），没有覆盖"旧连接还开着"的情况 | 加一个 fake-indexeddb 测试：先用版本 1 打开一个连接，再用版本 2 打开，断言旧连接收到 versionchange 后关闭、新连接完成升级、数据不丢 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 无 | 阶段定义没有列出审阅人需要运行的校验工具；required-sections、upstream-coverage、traceability 等传感器由引擎在写入时运行，本次审阅没有运行 | 结论来自逐行对照 nfr-requirements 的三份文档和 review-01.md、functional-spec.md、frontend-components.md、contract-summary.md 第 3 节和 C1、C3，以及 requirements.md 的 NFR1 至 NFR14 |

### Summary

性能设计、安全设计和逻辑组件与 U2 的功能设计和契约一致，用 Dexie、zod、i18next 和 React 都能实现，没有 Critical 问题。上一阶段的 R-01 已在设计中落实，只差测试；R-02 只处理了一半，中文复数键的写法和 U1 的键一致测试冲突，带区间的句子怎么组成也没写。traceability.json 漏了 tech-stack-decisions.md 的 7 条要求。建议修复这两条 Major 后批准。
