# U3 u3-travel-ledger — 逻辑组件（Logical Components）

依据：`security-design.md`、`performance-design.md`（本目录）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`。U1、U2 建立的组件和依赖方向不变，本文只列 U3 新增或扩充的部分。

| 组件 | 代码包 | U3 的变化 | 出错时的影响范围 |
|---|---|---|---|
| 出行计划规则 | `packages/domain` | 新增：`planTripChange`（预览和写入共用）、`computeOriginalShared`、`computeTripBasis`、国家代码清单 | 出行的保存、编辑、删除 |
| 契约结构 | `packages/domain` | 扩充：参与人 `returnDate` 可为 `null`；目的地严格结构（写）和宽松结构（读）；`TripChange` 拆成三种形状并带 `basis`；`TripChangePreview`、`TripFilter`；细分代码 `DUPLICATE`、`STALE` | 全部出行写操作 |
| 对话框基础组件 | `packages/ui` | 扩充：`Dialog` 加 `dismissible` 属性（为 `false` 时隐藏关闭按钮并阻止 Esc 和点击遮罩关闭） | 所有使用对话框的界面 |
| 事实存储实现 | `packages/persistence` | 实现 `saveTrip`（多人、进行中）、`previewTripChange`、`applyTripChange`、`listTrips`（批量取数、`matchedParticipationIds`）；仓储接收 `today()` 和 `now()` | 出行数据 |
| 出行页 | `apps/web` | 三个标签；"实际"标签的表格、卡片、筛选、搜索；"计划"和"日历"的说明 | 出行页 |
| 出行表单和对话框 | `apps/web` | `TripForm`（多人、单独日期、国家多选）、`TripScopeDialog`、`TripChangePreviewDialog`、`TripDeleteDialog` | 出行的新增、编辑、删除 |
| 文案和国家名称 | `packages/i18n` | U3 全部文字；`formatCountryName`；整句插值和复数形式 | 文字显示 |

## 失败域

| 失败 | 影响 | 处理 |
|---|---|---|
| 共享出行保存或编辑失败 | 这次操作 | 整次不生效，表单内显示原因，已填内容保留 |
| 预览加载失败 | 这次编辑或删除 | "确认"禁用，只能取消或重试 |
| 预览之后数据被改动（`STALE`） | 这次编辑或删除 | 提示"这条出行刚被改动过，请重新打开再试"，数据不变 |
| 出行列表读取失败 | 出行页的列表 | 显示"暂时无法读取出行"和错误代码，其他页面不受影响 |
| 国家名称解析失败 | 个别国家的显示 | 回退为显示国家代码 |

## Sources

- `security-design.md`、`performance-design.md`
- `construction/u3-travel-ledger/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
