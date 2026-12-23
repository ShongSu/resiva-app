# U4 u4-citizenship-results — 性能要求（Performance Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR5、NFR6：中档设备上一个人五年数据重新计算少于 250 ms、总览少于 2 秒；NFR7：20 个人、每人 1,000 次出行）、`construction/u4-citizenship-results/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C2、C3）。U1 至 U3 的性能要求照常适用。

| ID | 要求 | 目标 | 如何验证 | 何时验证 |
|---|---|---|---|---|
| NFR6.14 | 单个人的两条规则（PR 和入籍）各自只扫描一遍窗口内的日子（约 1,826 天），区间用游标比较，不对每一天重新过滤整个数组 | 一个人 1,000 次出行、50 段身份区间、50 段例外和排除期时，两条规则合计少于 10 ms（桌面 Chromium）；4 倍 CPU 降速下约 40 ms，在上游"一个人五年数据重新计算少于 250 ms"之内，20 个人合计约 800 ms（4 倍降速的 Chromium）。CI 里的上限是另一个基准：不降速的 Node 里 20 个人合计少于 1 秒 | CI：单元测试用 20 个人的固定规模数据，在 Node（不降速）里断言总耗时少于 1 秒（比降速后的目标更宽松，只能拦住明显的复杂度退化，不能证明达标）；代码审阅检查没有每天一次的数组过滤；精确数值在 U8 实测 | U4 结构、U8 数值 |
| NFR6.15 | 改变计算日期时，重新计算所有人的结果；改变安全余量或提醒范围时不重新计算规则（安全余量只影响界面上的建议天数，提醒范围只影响证件区域，所以它们都不在计算缓存的键里）；有写入通知时只让相关的人失效 | 20 个人时从改动到卡片更新少于 1 秒（4 倍 CPU 降速的 Chromium，包含 NFR6.14 的约 800 ms 计算和渲染）；打开总览少于 2 秒（上游 NFR6） | 组件测试断言：改变安全余量不触发规则计算，改变计算日期触发每人一次；缓存命中时不重新计算；数值在 U8 实测 | U4 结构、U8 数值 |
| NFR6.16 | "这是怎么算的"面板的区间列表只渲染前 10 条，"显示全部"后再渲染其余。原生 `details` 收起时子节点仍在文档里，所以不靠收起来省渲染，而是只渲染前 10 条；面板里较长的内容（区间列表）做成展开后才挂载的子组件（`details` 的 `onToggle` 之后再渲染） | 一个人有 500 段区间时，收起状态下文档里的区间行不超过 10 条（组件测试按行数断言，不按"没有节点"断言）；展开"显示全部"少于 200 ms | 组件测试 | U4 |
| NFR6.17 | 证件提醒区域的数据在 `apps/web` 里一次取得：新增一个只读的存储方法（例如 `listDocumentsForProfiles(profileIds)`，用 `profileId` 索引的 `anyOf` 批量取），不是每个人一次读取 | 20 个人、每人 20 个证件时少于 100 ms；总览首屏的证件读取次数固定（不随人数增长） | 存储测试对 Dexie 表方法计数，在 5 人和 20 人下相同 | U4 |
| NFR5.4 | 总览（结果卡片、说明面板、缺失清单、证件区域、计算日期选择器）和设置页新增部分在 360 px 宽度下不截断日期、数字和按钮，不出现横向滚动；触摸目标不小于 44×44 px | Playwright 在 360 px 和 1280 px 下断言无横向滚动（`scrollWidth ≤ clientWidth`）和触摸目标尺寸 | U4（不推迟，U3 的端到端模式延续） |
| NFR7.4 | 规模与上游 NFR7 一致：20 个人，每人 1,000 次出行、十年以上的历史、50 段身份区间、50 段例外、50 段排除期、20 个证件时，两条规则的结果正确，总览照常显示 | 规则结果与用小规模等价数据手算的黄金值一致（单元测试）；总览在 20 人的夹具下渲染并通过 axe（组件测试） | U4 |

说明：
- 上游 NFR6 的数值是"建议基线，以实测为准，可以调整"（需求第 6 节）。上表的 U4 目标是对它的细化，U8 实测后按实测调整。
- NFR6.9、NFR6.10、NFR6.13（U3）和 NFR6.14 至 NFR6.17 的精确数值实测、列表分页或虚拟滚动的决定，以及 U2 的 NFR5.2，已写入 `unit-of-work.md` 的 U8"负责"清单；实测脚本放在 `apps/web/perf/`（不进入 `npm run verify`），由 U8 创建。
- 测量基准沿用 U3：Playwright 的 Chromium，开启 4 倍 CPU 降速，在本地构建上测。
- U4 新增的计算是同步的纯函数，在主线程里运行；NFR6.14 保证每次计算只有几毫秒，所以不引入 Web Worker。若 U8 实测超标再考虑。

## Sources

- `inception/requirements-analysis/requirements.md`：NFR5、NFR6、NFR7
- `construction/u4-citizenship-results/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/contract-design/contract-summary.md`
- `inception/units-generation/unit-of-work.md`（U8 的负责清单）

## Assumptions & Open Questions

None.
