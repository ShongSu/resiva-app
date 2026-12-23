## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 审阅指令没有给出 `Date for this review:` 行，因此未填写日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/security-requirements.md > 第 2 节 NFR3.3、NFR3.4、NFR3.5；traceability.json > NFR3 行 | 上游 NFR3 的内容是"说明浏览器存储不等于加密存储、建议开启锁屏、备份标注为敏感"。NFR3.3（删除二次确认）和 NFR3.4（删除彻底）其实来自 FR2.3，不是 NFR3 的细化；NFR3 本身的要求在 U2 没有落实，traceability.json 却标为 OK。U2 正好引入了更敏感的数据：入籍排除期的"服刑、假释、缓刑"，以及证件信息。这类数据存在未加密的浏览器存储里，这个威胁没有写进第 1 节 | 在第 1 节加一条威胁："U2 新增服刑、假释、缓刑等高度敏感的记录，它们以明文存在本机浏览器存储里"。再加一条可测的 NFR3.x，例如在排除期表单顶部（或特殊情况分组）显示"这些信息只保存在本设备，浏览器存储不加密，建议开启设备锁屏"，用组件测试检查这段文字在两种语言下都存在。另外把 NFR3.3、NFR3.4 的来源改为 FR2.3（编号可以保留，也可以改挂 NFR8），让 NFR3 那一行的 target 指向真正覆盖它的要求 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/tech-stack-decisions.md > NFR11.2；traceability.json > NFR11 行 | 上游 NFR11 的核心是"不拼接界面文字片段、日期以标准格式存储"。NFR11.2 只要求两套文案的键一致，没有写不拼接。U2 有很多带变量的句子：functional-spec V2、V5 的"与 {类别}，{起止} 重叠"，WF3 的"PR，2021-03-01 起，至今"、空档行"… 至 … 无身份记录"，WF2 的"身份区间 N 段""其中 M 次出行只有他一人""已删除 某某"。这些句子在中英文里语序和单复数都不同，拼接后英文会出错。NFR11 行标为 OK，但关键部分没有覆盖 | 增加 NFR11.3：U2 所有带变量的文字都用 i18next 的整句插值，带数量的句子用复数形式（英文 one / other），不在代码里拼接字符串片段或日期；新增日期一律以 ISO 8601 无时间日期存储。验证方式：针对上面列出的句子写单元测试，分别用 en-CA 和 zh-Hans、数量 1 和 2 检查输出整句；如果能做到，再加一条 lint 或代码检查，禁止在 JSX 里用 `+` 拼接文案。traceability.json 的 NFR11 行 target 加上 NFR11.3 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/performance-requirements.md > 表格 NFR5.2 行 | 表头有 5 列，这一行只有 4 个单元格：验证方式落到了"目标"列，"U2"落到了"如何验证"列，"何时验证"列为空 | 补上缺失的单元格，例如目标写"不截断；触摸目标不小于 44×44 px"，如何验证写"Playwright 在 360 px 和 1280 px 下检查"，何时验证写"U2" | New |
| R-04 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/performance-requirements.md > NFR6.6 | "Playwright 在本地构建上手动测"前后矛盾：是自动测试还是人工测量没有说清。另外"少于 1 秒"是新定的数字，上游 NFR6 只有 250 ms 和 2 秒，这里没有写出处 | 二选一写清楚：U8 用 Playwright 脚本测量，或在中档设备上人工测量并记录结果。在说明里写明 1 秒是参照 NFR6 打开总览少于 2 秒推出来的本单元目标 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/performance-requirements.md > NFR7.2 | "列表照常显示"没有通过标准，测不出来。上游 NFR7 的规模是 20 个人、每人 1,000 次出行，这一条没有覆盖 U2 在这个规模下的流程：20 个人的人员列表要为每人计算"记录覆盖：完整 / 有空缺"，删除一个有 1,000 次出行的人要在一个事务里删掉 1,000 条参与记录 | 把"照常显示"改成可检查的结果，例如"全部 120 条记录都显示，排序正确，重叠检查结果与预期一致"。再加一条：在 20 人、每人 1,000 次出行的测试数据下，人员列表的覆盖状态正确，删除其中一人后其他 19 人的数据不变（存储测试） | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/tech-stack-decisions.md > NFR4.2 | 上游 NFR4 的通过标准有两部分：自动扫描无严重问题，加一次纯键盘的人工走查。NFR4.2 只写了 axe 扫描，可是"键盘可完成全部操作""折叠分组读出展开状态"axe 都查不出来 | 在验证方式里加上：Playwright 只用键盘完成添加身份、添加例外、归档、删除确认框的流程（包括 Esc 取消、焦点回到触发按钮）；断言 `summary` 或折叠按钮带展开状态；U2 完成时做一次纯键盘人工走查并记录结果 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/security-requirements.md > NFR3.5 | "证件昵称旁提示'不要填写证件号'"这一要求在 frontend-components.md 的 DocumentsSection 里没有，代码生成时容易漏掉。另外身份备注、例外的证据备注、排除期备注同样可能被写进证件号或案件号，提示只放在昵称旁 | 在依据里写明这条提示是本阶段新增的界面要求，并在代码生成计划里落到 DocumentsSection。考虑把提示扩展到证据备注和排除期备注，或者写明为什么只提示昵称 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/security-requirements.md > NFR3.4 | "删除后用他的 id 查询每张表都为空"对出行表不适用，出行表大概不是按人员索引的。功能设计里的两条关键结果也没有写进去：只有他一人的出行整条删除，其他人的参与记录不变（T10、T11）。U5 以后会加计划参与记录（契约 C4），这里也没有提 | 改写通过标准：档案、身份、覆盖、例外、排除期、证件、出行参与这几张表按他的 id 查询都为空；只有他一人的出行不再存在；其他人的参与记录和出行保持不变（T10、T11）。再加一句：U5 加计划参与后，这条要求扩展到计划表 | New |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/tech-stack-decisions.md > NFR8.3 | 这是一个可以安装的 PWA。数据格式从版本 1 升到 2 时，如果另一个标签页或已安装的应用窗口还开着旧版本，IndexedDB 升级会被阻塞，或者旧页面在升级后报版本错误。这种情况没有要求，用户可能看到页面卡住或报错 | 写明多窗口情况下的行为（如果 U1 已经处理，就写明沿用 U1 的哪条设计）：旧窗口收到版本变化时关闭连接并提示刷新；新窗口升级被阻塞时显示"请关闭其他 Resiva 窗口"，不丢数据。用 fake-indexeddb 或 Playwright 写两个连接的测试 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/security-requirements.md > NFR3.3 | 删除预览的数量和实际删除之间没有一致性要求。如果另一个窗口在确认框打开期间加了出行，实际删除的会比用户看到的多，这违背 NFR8 的"不会悄悄删除事实" | 二选一：写明 `deletePerson` 在事务里重新统计，结果与预览不同就拒绝并让用户重新确认；或者把这一点明确记为单人使用下可以接受的风险 | New |
| R-11 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/security-requirements.md > NFR12.4 | 验证方式只有"代码审阅"，CI 不会自动检查。以后有人加一条带昵称的日志，CI 也发现不了 | 加一条单元测试：替换 `logErrorCode` 和 `console`，触发删除失败、归档失败、校验失败，断言输出里不含测试人物的昵称、日期和备注 | New |
| R-12 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/tech-stack-decisions.md > NFR13.2；traceability.json > NFR13 行 | 上游 NFR13 是透明度："每个数字都能复现，不暗示官方身份或结果保证"。NFR13.2 只写了存储接口不读系统时间。U2 和 NFR13 最相关的界面内容没有写成要求：例外和排除期上的"未核实"标记，以及"系统不判断例外是否成立"的说明 | 增加 NFR13.3：例外和排除期每行都显示"未核实"，例外表单顶部有"系统不判断例外是否成立"的说明，两种语言都有；用组件测试检查 | New |
| R-13 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u2-household-profiles/nfr-requirements/traceability.json > NFR9 行 | 这一行的理由是"沿用 U1 的 NFR9.1"，意思其实是"已由 U1 的要求覆盖"，并不是"对 U2 不适用"。U2 的新页面和流程是否在仓库的跨浏览器测试（`.github/workflows/cross-browser.yml`）里跑，也没有说明 | 二选一：改为 OK，target 写"沿用 NFR9.1，U2 的人员详情和删除流程端到端测试加入跨浏览器测试"，并在 tech-stack-decisions.md 加对应的一行；或者在理由里写清楚为什么 U2 的新界面不需要在其他浏览器上验证 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 无 | 阶段定义没有列出审阅人需要运行的校验工具；required-sections、upstream-coverage、traceability 传感器由引擎在写入时运行，本次审阅没有运行它们 | 上面的结论来自逐行对照 requirements.md 第 3 节 NFR1 至 NFR14、functional-spec.md、frontend-components.md 和 contract-summary.md C1、C3 |

### Summary

三份文档基本和 U2 的功能设计一致，删除、归档、事务、数据升级和注入防护都有可测的要求，没有 Critical 问题。主要问题在 traceability：NFR3（本地敏感数据说明，U2 新增了服刑、假释等记录）和 NFR11（不拼接文字，U2 有很多带变量的句子）都标为 OK，但关键内容实际没有覆盖。建议修复这两条 Major 后再批准。
