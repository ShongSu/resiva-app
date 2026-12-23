# U3 u3-travel-ledger — 性能要求（Performance Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR5、NFR6、NFR7）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C1、C3）。U1 的性能要求（NFR6.1 至 NFR6.5、NFR7.1）和 U2 的（NFR6.6 至 NFR6.8）照常适用。

| ID | 要求 | 目标 | 如何验证 | 何时验证 |
|---|---|---|---|---|
| NFR6.9 | 出行页首屏列出出行（`listTrips` 加展开成行） | 5 人、共 1,500 条参与记录时，打开出行页到列表出现少于 1 秒（本地数据已在设备上） | Playwright 脚本在本地构建上测量，不是手动 | U8 发布前统一实测 |
| NFR6.10 | 筛选条件（人员、时间、国家、状态）由 `listTrips(filter)` 处理，搜索文字在界面内存里处理。`listTrips` 按 `profileId` 索引取参与记录，再用 `tripId` 批量取出行，不对每条参与记录各查一次 | 1,500 条参与记录时：改变一个筛选条件到列表更新少于 300 ms；输入一个搜索字符到列表更新少于 100 ms，且搜索输入不触发存储读取。一次筛选只调用 `listTrips` 一次 | 组件测试确认搜索不调用存储接口、一次筛选只调用一次 `listTrips`；存储单元测试确认查询次数不随出行条数增长（批量取数）；数值在 U8 实测 | U3 结构、U8 数值 |
| NFR6.11 | 保存、编辑、删除出行只让涉及的人的计算缓存失效 | 每次成功写入只发一条 `DataChanged`，`profileIds` 只含受影响的人（包括被移除的人） | 单元测试 | U3 |
| NFR6.12 | 编辑预览（`previewTripChange`）只读且按索引查询 | 按 `tripId` 和 `profileId` 索引取数据，不扫描全表；不写入、不发通知 | 单元测试 | U3 |
| NFR5.3 | 出行页、添加和编辑表单、"改谁"对话框、预览对话框在 360 px 宽度下不截断日期和按钮，不出现横向滚动；触摸目标不小于 44×44 px；不小于 768 px 用表格，小于用卡片 | Playwright 在 360 px 和 1280 px 下检查并断言触摸目标尺寸 | U3 |
| NFR7.3 | 规模与上游 NFR7 和 U2 的 NFR6.7 一致：一个人 1,000 次出行；一次共享出行的参与人数设计上没有上限（功能规格没有设上限），测试用 10 个参与人。重叠检查、`previewTripChange` 和 `applyTripChange` 在这个规模下结果正确 | 单元测试（1,000 次出行的重叠检查；10 人共享出行的保存、编辑、删除） | U3 |
| NFR6.13 | 列表规模处理：U3 先渲染全部符合条件的行，不做分页和虚拟滚动；U8 实测 NFR6.9、NFR6.10 的数值后，如果超出目标，在 U8 加分页或虚拟滚动（上游 NFR7 的"分页或虚拟滚动"推迟到 U8） | U8 的实测结果 | U8 |

性能数值的测量基准：Playwright 的 Chromium，开启 4 倍 CPU 降速（模拟中端手机），在本地构建上测；U8 发布前统一实测。

说明：U3 不改 PR 计算算法。出行写入后结果的重新计算沿用 U1 的计算缓存（按人员失效）。U2 留下的 NFR5.2（人员详情触摸目标尺寸）仍在 U8 处理；U3 的 NFR5.3 在本单元就要断言触摸目标尺寸。

## Sources

- `inception/requirements-analysis/requirements.md`：NFR5、NFR6、NFR7
- `construction/u3-travel-ledger/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
