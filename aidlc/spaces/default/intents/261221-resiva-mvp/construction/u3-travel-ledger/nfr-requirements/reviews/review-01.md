## Review

**Verdict:** NOT-READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 派发说明里没有 `Date for this review:` 这一行，所以这里不填日期
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/performance-requirements.md > NFR6.10；同目录 tech-stack-decisions.md > NFR10.4 | NFR6.10 写"筛选和搜索在界面内存里完成，不触发存储读取"，NFR10.4 写"筛选和搜索在 `apps/web`"。但 functional-spec 第 5 节把人员、时间、国家、状态四个条件放进 `TripFilter`，由 `listTrips(filter)` 在存储层处理；只有搜索文字是在界面层做的。现有 `listTrips` 在 `profileId` 变化时会读取 `tripParticipations` 表，还会对每条出行再查一次参与记录（逐条 `tripWithParticipations`）。NFR6.10 的"不调用存储接口"测试在切换人员、时间、国家、状态时无法成立，也没有说"全部家人"下 1,500 行的读取预算 | 把 NFR6.10 限定为"搜索文字"：搜索输入不触发存储读取，其余四个筛选条件的读取次数和耗时另写一条（例如每次切换筛选最多一次 `listTrips`，不逐条查询）。NFR10.4 同步改成"搜索在 `apps/web`，筛选条件的判断在 `listTrips`"。也可以改为一次读入后全部在内存过滤，但那样要同时修改 functional-spec 的 `TripFilter` 语义 | New |
| R-02 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/performance-requirements.md > NFR7.3 和 NFR6.9 | 上游 NFR7 要求每人 1,000 次出行，20 人，长列表分页或虚拟滚动；U2 的 NFR6.7 也用了每人 1,000 次出行。U3 的 NFR7.3 只写"一个人最多 300 条"，比上游小，且没有说明为什么降低。"一次共享出行最多 10 个参与人"读起来像新增了上限，而 functional-spec 第 2 节明确"没有上限"，AC3.5.4 也没有上限。这条要求没有任何分页或虚拟滚动的目标，上游 NFR7 的这一半既没有被覆盖，也没有写明推迟到哪个单元（traceability.json 里 NFR7 标为 OK） | 把 NFR7.3 改为上游规模：一个人 1,000 条出行、20 人时列表和重叠检查正确；把"10 个参与人"改写成测试规模而不是上限（例如"用 10 人的共享出行做测试，不设上限"）。新增一条列表分页或虚拟滚动的要求（含行数阈值和验证方式），或在 traceability.json 里明确写出推迟到哪个单元及原因 | New |
| R-03 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/security-requirements.md > NFR8.5 | "预览与确认使用同一个函数，结果一致"承诺过头。预览是只读且不在写事务里；确认是另一次事务。functional-spec WF2 第 5 步自己承认并发的第二个窗口会让确认时被拒绝。同一个函数也与接口形状不符：预览把全部冲突收集成 `conflicts: Issue[]`，确认则返回第一个顶层错误（V9），所以两者不可能是字面上的同一个函数。威胁表里"预览说无冲突，确认时改坏了别人的记录"也没有对应的措施：V4 的重叠检查必须在写入事务内部执行，否则两个标签页同时保存会各自通过检查。现有 `saveTrip` 和 `applyTripChange` 的重叠检查在事务内，但要求里没有写 | 把 NFR8.5 改成可验证的说法：预览和确认共用同一个纯计算（例如放在 `packages/domain` 的变更规划函数），在同一份输入数据下，"将改动、保持不变、新增、移除"逐项相等（单元测试）。另写一条：重叠和归档检查必须在写事务内重新执行，预览之后数据变了时确认被拒绝并给出可重试的提示（T14 之外再加一个两次读取之间数据被改的测试）。威胁表同步修改 | New |
| R-04 | Major | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/tech-stack-decisions.md > NFR13.3；packages/persistence/src/householdFactsRepository.ts | NFR13.3 写"存储接口不读系统时间"，验证方式是"ESLint 规则和单元测试"。实际代码有两处不符：仓储用 `deps.now ?? defaultNow` 写 `createdAt`、`updatedAt`，缺省会读系统时间；仓储用注入的 `today()` 做 V1 的 `FUTURE_DATE` 检查，所以存储层其实需要"今天"。`eslint.config.js` 里禁止 `Date.now()` 和 `new Date()` 的规则（DOMAIN_PURITY）只作用于 `packages/domain`，对 `packages/persistence` 没有规则。同时 NFR13.3 又说"进行中的筛选按今天计算到期，不在存储层读时间"，而 functional-spec 第 4 步 WF4 的时间和状态筛选在 `TripFilter` 里，`TripFilter` 没有"今天"字段。U2 的 NFR13.2 有同样问题，U3 照抄了 | 改写 NFR13.3：存储层的"今天"只能通过注入的 `today()` 获得，`now` 只用于时间戳；`TripFilter` 或 `listTrips` 增加调用方传入的"今天"参数（或说明时间筛选在界面层）。验证方式改成真实存在的手段：单元测试注入固定的 `today` 和 `now`，或新增 `packages/persistence` 的 lint 规则并在要求里写明要新增 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/tech-stack-decisions.md > 国家列表一行；security-requirements.md > NFR1.4 | 用 `Intl.DisplayNames` 加静态国家代码列表的决定本身可行：不需要网络，Node 22 和 NFR9 范围内的浏览器都支持。但缺少几处可检查的要求：`Intl.DisplayNames` 对不认识的代码默认回退成代码本身，需要一个测试断言静态列表里每个代码在 en-CA 和 zh-Hans 下都能解析出不同于代码的名称；没有写列表的范围（249 个 ISO 3166-1 代码，是否包含 `XK` 等非 ISO 项）；没有写排序规则（WF1 第 7 步要按本地语言排序，应指定 `Intl.Collator`）；没有把 NFR9 的浏览器矩阵与 `Intl.DisplayNames` 的支持联系起来；测试不应依赖某个 ICU 版本给出的具体名称 | 在 NFR1.4 或技术栈表里加一句：列表范围、每个代码都能解析名称的测试、用 `Intl.Collator` 排序、测试只断言"名称存在且不等于代码"，不断言具体文字 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/tech-stack-decisions.md > 存储一行；packages/domain/src/contracts/entities.ts（`destinations`） | U1 存下来的 `destinations` 是最长 120 字符的任意字符串，U3 改成只接受国家代码，并且读出后也用 zod 校验（NFR2.3：不通过按存储故障处理）。文档写"本地数据格式不变，不新增迁移"，但没有说明库里已有的自由文本目的地怎么处理。目前 apps/web 里没有写入 `destinations` 的界面，风险很小，但没有一句话把它定下来，也违反上游 NFR8"不悄悄删除事实"的精神 | 补一句：已有数据中没有自由文本目的地（说明依据），或者规定读出时遇到不是国家代码的值的处理方式（例如保留并显示原文，不当作存储故障） | New |
| R-07 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/tech-stack-decisions.md > NFR14.3；vitest.config.ts | NFR14.3 写 `packages/domain/src` 行覆盖率不低于 95%，验证方式是"CI 覆盖率检查"。现有 `vitest.config.ts` 只有全局 `lines: 80`，没有按目录的 95% 阈值，上游 NFR14 也没有要求 95%。这条要求现在不会被任何检查执行 | 要么删掉 95%，要么写明"在 `vitest.config.ts` 增加 `packages/domain/src` 的 95% 阈值"并列为 U3 的任务 | New |
| R-08 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/performance-requirements.md > NFR6.9、NFR6.10 | 两条数值目标（1 秒、100 ms）都推迟到 U8 实测，而且 NFR6.9 的验证方式写"Playwright 在本地构建上手动测"，自动和手动混在一起。没有写设备基线（上游 NFR6 说"中档设备"），没有写搜索输入是否做防抖或延迟渲染。结果是 U3 阶段没有任何可以失败的数值检查。这与 U2 的做法一致，但 U3 的列表是性能最敏感的界面 | 写明设备基线和测量方法（例如 Playwright 在固定的 CPU 降速下测量），并说明 U3 阶段是否至少有一个粗略的自动检查（例如 1,500 行下渲染不超过某个宽松的上限） | New |
| R-09 | Minor | aidlc/spaces/default/intents/261221-resiva-mvp/construction/u3-travel-ledger/nfr-requirements/traceability.json > NFR3、NFR12 两行；security-requirements.md > NFR12.5 | NFR3 的上游含义是"本地敏感数据说明和备份标注为敏感"，NFR3.6 讲的是误删确认，对应关系偏弱，应写明 NFR3 的其余部分属于哪个单元（U6）。NFR12.5 没有覆盖 WF4 第 8 步要求的"读取失败只显示错误代码，不显示数据库原始错误"。冲突提示里含昵称和日期，是给用户看的，不是日志，应在要求里写明它不进入日志 | 在 traceability.json 的 NFR3 目标里写明"其余由 U6 负责"；在 NFR12.5 增加"读取失败只显示错误代码"和"冲突提示文字不写入日志"，并对应 T24 或新增测试 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| ID 冲突检查（对 U1、U2 和 inception 里的 NFR 编号做全文比对） | 通过：NFR1.4、NFR2.10 至 NFR2.12、NFR3.6、NFR4.3、NFR5.3、NFR6.9 至 NFR6.12、NFR7.3、NFR8.4、NFR8.5、NFR10.4、NFR11.3、NFR12.5、NFR13.3、NFR14.3 都没有被 U1、U2 使用 | 没有编号冲突。NFR10.4、NFR10.5 只出现在 U1 评审记录 `review-01.md` 的建议里，那里的含义（构建可重复、数据库版本号）与 U3 的 NFR10.4（边界 lint）不同，但 U1 终稿没有采纳，所以不构成冲突 |
| 上游 NFR1 至 NFR14 覆盖检查（traceability.json） | 14 项都有目标，NFR9 标 N/A 并给出理由 | 表面完整，但 NFR3、NFR7 的覆盖偏弱，见上面的 Major 和 Minor 发现 |
| 现有代码核对（`packages/persistence`、`packages/domain/src/contracts`、`eslint.config.js`、`vitest.config.ts`） | 发现 `defaultNow`、缺少 persistence 的时间 lint 规则、没有 95% 的覆盖率阈值；`saveTrip` 仍写死 `ongoing: false` 和只处理 `participants[0]` | 前两项见 NFR13.3 和 NFR14.3 的发现；后一项已在 functional-spec 第 2 节和第 5 节说明由 U3 改动，不算要求文档的缺陷 |

### Summary

U3 的 NFR 文档结构完整，编号没有冲突，对 U2 的沿用也基本合理。但有 4 项 Major：筛选的性能要求与 functional-spec 的存储层筛选互相矛盾，NFR7.3 的规模低于上游并缺少分页覆盖，NFR8.5 的"同一个函数"承诺在预览与确认分属两次事务时无法兑现，NFR13.3 的"存储层不读时间"与现有代码和 lint 配置不符。Major 超过 2 项，所以是 NOT-READY；按上面的修改后重新评审即可。
