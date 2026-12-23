# U2 u2-household-profiles — 逻辑组件（Logical Components）

依据：`security-design.md`、`performance-design.md`（本目录）、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`。U1 建立的组件和依赖方向不变，本文只列 U2 新增或扩充的部分。

| 组件 | 代码包 | U2 的变化 | 出错时的影响范围 |
|---|---|---|---|
| 区间规则 | `packages/domain` | 新增：身份区间、例外、排除期的重叠检查；身份空档计算；`findArchivedNewParticipants` | 对应的保存操作 |
| 契约结构 | `packages/domain` | 扩充：U2 字段的取值、长度限制和细分错误代码（`SPECIAL_OVERLAP`、`PERSON_ARCHIVED`、`FUTURE_DATE`、`TOO_LONG`）；`previewDeletePerson`、`DeletePersonSummary` | 全部写操作 |
| 事实存储实现 | `packages/persistence` | 新增三张表和数据格式版本 2；实现 U2 的方法；`saveTrip`、`applyTripChange` 加 V10 | 全部数据 |
| 人员详情 | `apps/web` | 六个分组、各分组表单、两个确认框、分组锚点 | 人员详情页 |
| 人员列表和切换器 | `apps/web` | 归档显示规则、"显示已归档"开关、当前人员被归档或删除时的切换 | 家庭页、总览 |
| 文案 | `packages/i18n` | U2 全部文字，使用整句插值和复数形式 | 文字显示 |

## 失败域

| 失败 | 影响 | 处理 |
|---|---|---|
| 某个分组保存失败 | 只有这个分组 | 分组内显示"保存失败，数据没有改动"，其他分组不受影响 |
| 删除事务失败 | 删除操作 | 全部数据不变，对话框内显示失败 |
| 删除预览失败 | 删除操作 | "永久删除"禁用，只能取消 |
| 数据格式升级被另一个窗口阻塞 | 应用启动 | 显示"正在等待其他窗口关闭"，旧窗口提示刷新 |

## Sources

- `security-design.md`、`performance-design.md`
- `construction/u2-household-profiles/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
