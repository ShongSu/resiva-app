# U7 u7-import-calendar — 性能要求（Performance Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR5；NFR6：中档设备上一个人五年数据重新计算少于 250 ms；NFR7：20 个人、每人 1,000 次出行）、`construction/u7-import-calendar/functional-design/functional-spec.md`（第 3 至 6 节）、`inception/contract-design/contract-summary.md`（C2、C6、C8）。U1 至 U5 的性能要求照常适用；测量基准沿用 U3 至 U5：Playwright 的 Chromium，4 倍 CPU 降速，本地构建。功能设计第 2 轮评审留下的一点（`writeTripInTx` 每次调用都重新读数据，5,000 组会重复读 5,000 次）在 NFR6.24 里定成要求。

| ID | 要求 | 目标 | 如何验证 | 何时验证 |
|---|---|---|---|---|
| NFR6.23 | 读取和检查 CSV：先看 `File.size`，超过 1 MB 不读内容；5,000 行的文件，解析加五步检查加生成预览。检查期间页面可以照常滚动和点击：`packages/domain` 的解析和逐行检查提供可分段调用的形式（例如每次处理一批行、返回中间状态），`apps/web` 每处理 500 行用 `setTimeout(0)` 让出一次；第 3 至 5 步（合并、与已有出行比较、文件内比较）按 NFR2.20 的排序扫描一次完成。功能规格第 7 节的 `parseTripCsv`、`validateImportRows` 保留为一次处理全部行的便捷形式，内部调用分段形式 | 5,000 行、已有 20 人每人 1,000 次出行时，从选好文件到预览出现少于 2 秒（4 倍降速）；CI 基准：不降速的 Node 里同样规模的纯检查少于 1 秒 | CI 单元测试（规模夹具，耗时上限只拦明显退化）；组件测试断言检查期间有让出；数值在 U8 实测 | U7 结构、U8 数值 |
| NFR6.24 | 写入：`importTrips` 在一个事务里调用一次 `loadPlanContext` 读出所有涉及的人和他们的已有出行，再做一次批次标记的整表扫描（NFR8.13），之后在内存里检查和累加，逐组写入时不再重复读取；写入核心（`tripWrite.ts`）新增一个接受预先读出的上下文的写入函数，`writeTripInTx` 的现有行为不变 | 5,000 行一次导入，事务在 3 秒内完成（4 倍降速）；CI 基准：fake-indexeddb 上 5,000 行少于 5 秒；一次导入只调用一次 `loadPlanContext`，与组数无关 | 存储测试：`createTripWriteCore` 的 `loadPlanContext` 用依赖注入的包装统计调用次数，5 组和 500 组都是 1 次；耗时上限；数值在 U8 实测 | U7 结构、U8 数值 |
| NFR6.25 | 日历只计算当前月份（约 31 天）的每日状态；换月时重算；数据变化时只重算当前月 | 换月到网格更新少于 200 ms（4 倍降速）；一个人有 1,000 次出行时同样 | 组件测试断言只请求当前月范围；数值在 U8 实测 | U7 结构、U8 数值 |
| NFR6.26 | 预览的四块各自超过 50 行时只渲染前 50 行，"显示全部"后再渲染其余 | 5,000 行错误时，预览首屏的行元素不超过 200 个；展开一块少于 500 ms（4 倍降速） | 组件测试按行数断言 | U7 |
| NFR7.6 | 规模：1 MB、5,000 行的文件上限；20 个人、每人 1,000 次已有出行时，检查和写入的结果正确 | 规则结果与小规模等价数据手算一致；第 5,001 行和 1 MB 加 1 字节的文件被拒绝 | 单元测试、存储测试 | U7 |
| NFR5.6 | 导入对话框、预览和日历在 360 px 宽度下不截断日期、数字和按钮；页面不横向滚动（月网格只在网格内部滚动）；日历每格和触摸目标不小于 44 × 44 px | Playwright 在 360 px 和 1280 px 下断言页面无横向滚动和触摸目标尺寸 | U7 |

说明：
- 上游 NFR6 的数值是"建议基线，以实测为准，可以调整"。上表是对它的细化；NFR6.23 至 NFR6.25 的精确数值实测加入 U8 已有的实测清单（`apps/web/perf/`）。
- U7 不使用 U5 的规划 Worker：CSV 检查在主线程分段执行，日历每次只算一个月，都不需要后台线程。

## Sources

- `inception/requirements-analysis/requirements.md`：NFR5、NFR6、NFR7
- `construction/u7-import-calendar/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/contract-design/contract-summary.md`：C2、C6、C8
- `construction/u7-import-calendar/functional-design/reviews/review-02.md` 的待解决点

## Assumptions & Open Questions

None.
