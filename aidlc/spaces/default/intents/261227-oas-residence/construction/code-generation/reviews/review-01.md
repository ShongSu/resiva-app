## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-27T17:58:06Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | apps/web/src/features/overview/OasResultCard.test.tsx > 测试 'shows the two not-counted lines only when they are above zero' 里的注释 | 注释写"整天在外 365 天"，但出行 2024-01-01 到 2024-12-31 的整天在外日子实际是 364 天（1 月 2 日到 12 月 30 日）。断言本身正确：第 7 个生日年里有 199 天，超过 365 的一半，结果 5 年、记录不全 2 年、长时间离境 1 年都与代码一致。 | 把注释改成 364 天，避免以后有人按注释改出错的测试数据。 | New |
| R-02 | Minor | packages/domain/test/oas-residence.test.ts 的 E4 用例 | 2 月 29 日出生只测了 18 岁生日和生日年的起止，没有测这种人的长时间离境切分和记录完整性判定。代码路径与其他出生日期共用 sameDayYearsAfter 和 toDayNumber，我没有找到缺陷，所以这只是覆盖缺口。 | 可选：加一个 2 月 29 日出生、离境跨 366 天的生日年的用例，固定 183 与 184 天的边界。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| npx vitest run packages/domain/test/oas-residence.test.ts | PASS：33 个测试全部通过 | 覆盖 BR2.1 到 BR4.4。逐项核对：18 岁生日和 2 月 29 日取 3 月 1 日（E4）；生日年起止和 365/366 天长度；截止日取评估日期与 knownThrough 较早者；183 天不算、184 天算长时间离境；366 天的年里 183 天与 184 天结果不同（E10）；天数相同取前一年（E8）；兜底只扣天数最多的一年；离境全在 18 岁前不扣年；同年两次离境只记一次；进行中的出行算到截止日且被扣的年随截止日变化；被扣优先于记录不全（E12）；当前生日年已确认天数扣掉在外日子和未覆盖日子。断言都是具体值（toEqual、固定天数），不是恒真断言。 |
| npx vitest run packages/persistence/test/householdFacts.test.ts packages/persistence/test/backup-roundtrip.test.ts | PASS：26 个测试 | 整份替换语义（只改名字出生日期不变、不带则删除）和备份往返、旧版本备份保留出生日期都有测试。 |
| npx vitest run apps/web/src/app/CalculationProvider.test.tsx | PASS：9 个测试 | OAS 缓存测试用引擎调用次数断言：同人同评估日期命中缓存；数据变化事件后重算且重读快照；knownThrough 变化后旧条目被删（回到旧日期又重算）；设置变化不触发重算。代码里 oasCache 与 resultCache 同时按人员和 knownThrough 清理，并且读取期间数据或今天变化时不写缓存。 |
| npx vitest run apps/web/src/features/overview/OasResultCard.test.tsx apps/web/src/features/overview/ResultCards.test.tsx apps/web/src/features/family/PersonFormPage.test.tsx | PASS：43 个测试（OasResultCard 8、ResultCards 26、PersonFormPage 9） | 缺出生日期、未满 18 岁、已计算、0 年不显示的两类未计入行、固定说明、计算失败都有断言；中英文卡片文字都用正则检查不含 eligible/qualified/guarantee 和 有资格/合格/保证；新建页出生日期栏保存和未来日期被拒；PR、入籍、OAS 三张卡片顺序。我另外读过 en-CA.json 和 zh-Hans.json 的 oas 键，没有禁用词。 |
| grep 搜索 packages/domain/src 里的 new Date、Date.now、performance.now | 无匹配 | 计算模块不读系统日期，oasResidence.ts 只用传入的 evaluationDate 和 knownThrough。 |
| 端到端测试、全量测试、ESLint、类型检查 | 未运行 | 按评审要求不跑端到端和全量套件；ESLint 的模块边界规则和覆盖率由构建测试阶段检查。code-summary.md 记录端到端 16 个通过，我没有独立验证。 |

### Summary

计算模块与 rules.md 的 BR2.1 到 BR4.4 逐条一致，我没有找到算法、缓存失效或措辞上的缺陷；上面四组单元命令都通过，测试断言的是具体值。只有一处测试注释的天数写错和一处可选的覆盖缺口，都不阻塞。
