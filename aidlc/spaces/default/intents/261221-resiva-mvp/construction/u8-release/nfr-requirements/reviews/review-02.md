## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-25T03:40:20Z
**Iteration:** 2
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/tech-stack-decisions.md > NFR6.33（性能实测清单） | 清单漏了各单元明确留给 U8 的数值，也和上游目标不一致。漏项：U1 的 NFR6.1（一个人五年 250 ms）、NFR6.2（总览 2 秒）、NFR7.1（20 人完整规模）；U2 的 NFR6.6（人员详情 1 秒）、NFR6.7（删除预览 500 ms）；U5 的 NFR6.18（1 秒）、NFR6.19（最早达标日期搜索 2 秒）、NFR6.20（主线程单次不超过 50 ms 和点击 200 ms 内响应）、NFR6.22（200 条计划首屏 1 秒）；U6 的 NFR6.30（CSV 导出 1 秒）；U7 的预览展开 500 ms。不一致：写的是"U5 的 20 人对比 2.5 秒"，但 U5 的 NFR6.18 目标是 1 秒，2.5 秒来自 U5 的偏离说明，没有说明以哪个为准；NFR6.13 写成"1,000 条"，而 U3 的 NFR6.9、NFR6.10 规模是 5 人共 1,500 条参与记录。 | 把清单改成逐条对应各单元 NFR 的完整表（含上面全部漏项和 U1 到 U7 的 NFR6.x、NFR7.x 编号），每项写明目标值、规模夹具和降速倍数；明确 U5 的对比目标以 1 秒还是 2.5 秒为准，并说明理由；NFR6.13 的触发规模统一为 1,500 条参与记录。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/tech-stack-decisions.md > 整体（缺少 U1、U5、U6 留给 U8 的三项） | 三项明确交给 U8 的事项没有任何要求：(1) 真实浏览器里的回滚核对：U6 的数据版本 3 升 4 回滚和升级失败回滚（U6 NFR8.20）、U5 回滚后孤立计划参与记录的行为，三份 code-summary 都写了"真实浏览器需人工核对"。把 NFR8 整体标为 N/A（traceability.json）也不成立，这一项属于 NFR8。(2) 安装图标：U1 code-summary 说"PNG 图标在 U8 补齐"，现有 `vite.config.ts` 的清单只有 SVG 图标；iOS 主屏幕图标和部分浏览器的可安装性要靠 PNG，而 US8.2 和 NFR1.9 正是要求安装可用。(3) 包体积：U1 到 U6 都提到主包约 664 至 850 kB 超过 Vite 的 500 kB 警告，U5 建议分包，U8 的要求里没有体积预算，也和打开总览 2 秒的目标无关联。 | 增加要求：(1) 在 Chromium、Firefox、WebKit 上人工或脚本核对版本 4 到版本 3 的回滚和升级失败回滚，结果写进发布说明，并把 NFR8 对应到这一项；(2) 补齐 PNG 图标（192、512、maskable 和 apple-touch-icon），随包打包并被预缓存，`check:dist` 检查清单图标都存在；(3) 给出主包体积预算或明确"接受警告并记录实测首屏时间"的决定，并写明验证方式。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/security-requirements.md > 第 1 节威胁表和第 2 节要求 | 漏掉 U1 留给 U8 的安全检查：U1 的 NFR2.7 要求托管必须使用 HTTPS（验证方式写"U8 发布检查"），U1 security-design 第 7 节写明"U8 发布检查表中列入网址必须为 HTTPS，并补上 `frame-ancestors` 响应头"。本阶段的威胁表没有点击劫持，也没有 HTTPS 和响应头；而 Service Worker、持久存储在非 HTTPS 下不可用，这是公开发布的前提。托管还没选定，要求至少要写成发布检查项。 | 增加一条要求：托管选定后，发布清单检查 HTTPS、`frame-ancestors 'none'`（或托管支持的等价头）、HSTS 等响应头，并在托管支持的前提下用一条命令或手动步骤验证；托管不支持设响应头时，把点击劫持风险和接受理由记入发布说明。 | Resolved (reviewer) |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/security-requirements.md > NFR13.8 和 NFR10.9（规则核对） | U4 code-summary 明确留给 U8 的"规则核实"没有要求：对照 `docs/rules/rules-verification.md` 核对边界规则，核对后把两条规则定义的 `boundaryStatus` 改为 `verified`，卡片上的"边界规则待核实"才会消失。NFR10.9 只写"规则核对清单写清来源网址、核对日期"，没有写发布前必须完成这次核对、谁核对、没核对完时怎么办（是否允许公开发布带"待核实"标记）。这直接关系到不给用户错误结论（NFR13）。 | 增加一条要求：发布前逐条核对边界规则，记录核对人、日期和结果，通过后才改 `boundaryStatus`；写明未核实完成时的发布决定（保留"边界规则待核实"提示并在发布说明里写明，还是阻止公开发布），并给出验证方式（例如测试断言发布版本的规则元数据状态与核对清单一致）。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/security-requirements.md > NFR13.8 的文案词表 | 词表无法自动判断，也有自相矛盾：英文禁用 `official`"作为对本应用的描述时"，但文案检查测试只能按词匹配，分不出上下文；免责整句本身（U6 的"不是 IRCC 官方表格"）既含"官方"也含 `IRCC`，而本条又规定"IRCC 只出现在官方资料的名称和说明里"。 | 写明检查方式：词表加白名单（免责整句、官方资料名称），或只对白名单之外的文案报错；把 `official` 的限制改成可匹配的具体短语（例如 `official app`、`officially`）。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/security-requirements.md > NFR2.24 | 许可证检查有两处没定义。我核对了 `package-lock.json`：生产依赖没有超出允许清单的许可证（BlueOak-1.0.0、CC-BY-4.0、MIT OR CC0-1.0 都只出现在开发依赖上），所以清单本身不会让现有构建失败。但"及其组合"没写 AND 与 OR 的判定（`MIT OR CC0-1.0` 是否通过），也没写锁文件条目缺少许可证字段或写成 `UNLICENSED`、`SEE LICENSE IN` 时怎么办。 | 写明：SPDX 表达式用 OR 时只要有一项在清单内即通过，用 AND 时每一项都要在清单内；缺少许可证或不能解析时构建失败并列出包名；在单元测试里覆盖这几种输入。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/security-requirements.md > NFR12.10 | 扫描 `docs/release/` 里不出现 `@` 的测试会误报：发布说明和性能报告里很可能写到带作用域的包名（如 `@axe-core/playwright`），而 `npm run perf` 生成的 `docs/release/performance.md` 也在这个目录里。 | 把检查改成匹配邮箱形态（`S+@S+.S+`）、`~/.ssh`、`id_ed25519` 和 `/Users/` 路径，并写明生成文件也在检查范围内。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u8-release/nfr-requirements/tech-stack-decisions.md > NFR10.9 | 要求"相同产物"，验证方式却只写"CI 已在干净环境构建"，那并不比较两次产物。Service Worker 预缓存清单的哈希也没有说明是否稳定。 | 验证方式改为：同一提交在干净目录各构建两次，比较 `dist` 的文件清单和哈希，并写出允许的差异；或者降低要求为"依赖版本和 Node 版本固定"，不声称产物逐字节相同。 | Resolved (reviewer) |

> R-01 Reviewer note: 已改为逐条对应的完整表，含目标、夹具和降速；U5 以 1 秒为准并给出 1 至 2.5 秒的处理；NFR6.13 统一为 1,500 条参与记录; Required action: 无

> R-02 Reviewer note: 已新增真实浏览器回滚核对、PNG 安装图标和首屏体积预算三条要求; Required action: 无

> R-03 Reviewer note: 已加入点击劫持威胁和 NFR2.25（HTTPS、`frame-ancestors` 等响应头；托管不支持时记录风险）; Required action: 无

> R-04 Reviewer note: 已加入规则核实发布检查、`boundaryStatus` 改为 `verified` 的条件、未核实时的发布决定和测试; Required action: 无

> R-05 Reviewer note: 已写明白名单先剔除再按词表匹配的步骤; Required action: 无

> R-06 Reviewer note: 已写明 SPDX AND/OR 判定、缺字段和 UNLICENSED 的失败规则及测试用例; Required action: 无

> R-07 Reviewer note: 已改为邮箱形态等模式，范围含 `docs/release/` 和 `docs/rules/` 全部文件，并以 `@axe-core/playwright` 为不报错例子; Required action: 无

> R-08 Reviewer note: 已加入两次干净构建比较文件清单和 SHA-256 的 `compare-builds.mjs`; Required action: 无

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| traceability（主机已运行） | pass true，gaps 为空 | 追溯文件结构和覆盖通过 |
| 与 U1 至 U5 性能要求、U1 安全要求的交叉核对（本评审人工执行） | 编号和目标一致 | 修改没有引入新的不一致 |

### Summary

上一轮八个问题（四个 Major、四个 Minor）都已解决，修改没有引入新的 Critical 或 Major 问题。开发者可以据此实现 U8 的性能实测、发布检查和安全要求，无需再向架构方提问。
