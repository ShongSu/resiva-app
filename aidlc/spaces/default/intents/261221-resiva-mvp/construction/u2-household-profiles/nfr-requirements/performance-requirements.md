# U2 u2-household-profiles — 性能要求（Performance Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR5、NFR6、NFR7）、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C3）。

| ID | 要求 | 目标 | 如何验证 | 何时验证 |
|---|---|---|---|---|
| NFR6.6 | 打开人员详情（读取一个人的全部事实） | 本地数据已在设备上时少于 1 秒 | Playwright 在本地构建上手动测 | U8 发布前统一实测 |
| NFR6.7 | 删除预览统计 | 一个人 1,000 次出行时少于 500 ms；只读，按 `profileId` 索引查询，不扫描全表 | 单元测试检查使用索引查询；数值在 U8 实测 | U2 结构、U8 数值 |
| NFR6.8 | 身份、例外、排除期和证件的改动只让这个人的计算缓存失效 | 每次写入只发一条 `DataChanged`，`profileIds` 只含相关人员 | 单元测试 | U2 |
| NFR5.2 | 人员详情的六个分组在 360 px 宽度下不截断日期和按钮；触摸目标不小于 44×44 px | Playwright 在 360 px 和 1280 px 下检查 | U2 |
| NFR7.2 | 一个人有 50 段身份区间、50 段例外和排除期、20 个证件时，列表照常显示，重叠检查结果正确 | 单元测试 | U2 |

说明：U2 不改 PR 计算算法，NFR6.1 至 NFR6.5（U1）照常适用。

## Sources

- `inception/requirements-analysis/requirements.md`：NFR5、NFR6、NFR7
- `construction/u2-household-profiles/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
