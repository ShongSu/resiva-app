## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-27T17:08:26Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261227-oas-residence/inception/requirements-analysis/requirements.md > FR3.3 and FR3.2 | 只有"单次离境超过 183 天"才扣年。同一个生日年里连续多次各 150 天的离境（累计 300 天在境外），或两次离境之间只隔一天回国，这一年仍然算满 1 年。这和请求里"保守算法、只计确认在加拿大的日子"的方向不一致，而且文档没有把这个口径写出来让人确认。F1 选 C 是按"一次离境"，F1 的 B 选项（累计）被放弃，但没有记录对累计情形的明确接受。 | 在 FR3.3 或"假设"里明确写出：多次短离境累计超过半年、或相隔很短的多次离境，按规则仍计为一年（并给一个验收示例）；或者请产品负责人确认是否要加一条累计上限。批准前需要这个口径被明确认可。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261227-oas-residence/inception/requirements-analysis/requirements.md > FR4.4 | 部分养老金参考比例"已满整年数 / 40"对任何年数都显示。官方部分养老金需要至少满 10 年，已满 3 年时显示"约为全额的 3/40"会误导用户以为已有领取资格。FR4.7 只限制了词汇，没有限制这种含义。 | 规定：已计入年数不足 10 年时不显示该比例（或改为"满 10 年后才有部分养老金"），并加对应验收示例（例如 9 年和 10 年两种情形）。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261227-oas-residence/inception/requirements-analysis/requirements.md > FR3.3 and NFR7 | FR3.3 要求与 `sumFullDaysAbroad` 用同一种算法，但该函数在 apps/web/src/features/trips/tripRows.ts（界面功能目录），而 NFR7 要求 OAS 计算在不引用界面的计算模块里。计算模块不能直接引用它。 | 写明：计算模块里要重新实现"整天在外"（不含出发日和返回日），并用测试和 `sumFullDaysAbroad` 的结果对齐；或写明把它挪进计算模块。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261227-oas-residence/inception/requirements-analysis/requirements.md > 第 5 节和 FR6 | 请求明确写了"数据格式升级、旧备份能升级"，需求按 F6 选 A 保持第 4 版，偏离已在第 5 节列出，我核对到 `birthDate` 确实已在 PersonProfile 和输入校验里，所以理由成立。但对人来说这是对原始请求的否决，批准时应当被看见。 | 批准时确认这一偏离；FR6.2 的往返测试要包含"有出生日期和无出生日期"两种人，已经写了，保持即可。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261227-oas-residence/inception/requirements-analysis/requirements.md > FR4.4 | "距 10/20/40 年还差多少"和"已满整年数"的显示方式没有写：年数不足一年的人显示 0 年还是不显示；"本生日年已确认 N 天"在这一年记录不全时是否仍显示。 | 补一个空状态示例（刚满 18 岁、0 个已结束生日年）。 | New |

### Summary

编号核对：traceability.json 的 ids 与 requirements.md 的 FR1–FR6（含子项）和 NFR1–NFR7 完全一致，kind 和 of 都正确。需求整体可实现，规则有 Given/When/Then 示例；开放的两个 Major 都有明确的补写办法，不阻塞开发，但建议批准前确认离境累计口径和 10 年以下的比例显示。
