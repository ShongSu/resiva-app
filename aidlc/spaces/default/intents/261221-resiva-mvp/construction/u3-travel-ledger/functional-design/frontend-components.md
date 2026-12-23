# U3 u3-travel-ledger — 前端组件（Frontend Components）

依据：本阶段 `functional-spec.md`（WF1 至 WF4、V1 至 V9、T1 至 T33）；U1 已有的 `apps/web/src/features/trips/`（`TripsPage`、`TripForm`、`ActualTripList`）；U2 的 `AppContext`（`people` 只含未归档的人，`allPeople` 含已归档的人）。

## 1. 组件层次

```
TripsPage                         出行页，三个标签
├─ TripTabs                       实际 / 计划 / 日历（图标加文字）
├─ ActualTripsTab
│  ├─ TripFilters                 人员、时间、国家、状态
│  ├─ TripSearchBox               搜索框
│  ├─ TripTable                   桌面（不小于 768 px）
│  ├─ TripCardList                手机
│  └─ EmptyState                  没有符合条件的出行 + 清除筛选
├─ ComingSoonPanel                "计划"和"日历"标签的说明
├─ TripForm                       添加和编辑共用的表单（对话框）
│  ├─ ParticipantPicker           同行人复选框（编辑"只改这一个人"时只读）
│  ├─ SharedDateFields            共用的离开日期、返回日期、"仍在境外"
│  ├─ PerPersonDates              每个人的"单独设置日期"，默认折叠
│  ├─ CountryMultiSelect          目的地（国家多选）
│  └─ PurposeField、NotesField
├─ TripScopeDialog                "只改这一个人 / 所有同行人"（删除时同样）
├─ TripChangePreviewDialog        预览：将改动、保持不变、新增、移除、冲突
└─ TripDeleteDialog               删除确认
```

## 2. 组件说明

| 组件 | 属性和状态 | 交互 |
|---|---|---|
| `TripsPage` | 当前标签（URL 参数 `tab=actual|planned|calendar`，默认 `actual`） | 切换标签不丢失"实际"标签的筛选（同一次会话内） |
| `TripFilters` | `profileId`（默认当前人员，可选"全部家人"）、`period`（`all` / 年份 / 自定义起止日期）、`country`、`status`（`all` / `completed` / `ongoing`）；状态保存在页面内存里，不写入 localStorage（Q6） | 改变任意条件立即过滤；"清除筛选"回到默认 |
| `TripSearchBox` | 文字；在目的、备注和按当前语言显示的国家名称里不区分大小写地匹配 | 输入时过滤；清空恢复 |
| `TripTable` / `TripCardList` | `rows`（由 `listTrips` 的结果展开：每条参与记录一行，行内带所属出行和同行人）、`people`、`allPeople` | 一行是一个人的一次出行；"同行"栏列出其他同行人，已归档的人名字旁标"已归档"；进行中显示"进行中"；不显示天数；操作为"编辑"和"删除"，作用于这一行所属的出行，这一行的人是"只改（删）这一个人"里的那个人；用 `data-testid` 标记 |
| `TripForm` | `mode: 'create' | 'edit'`、`initial`、`scope`（编辑时：`this-person` 或 `all-participants`）；表单值、每人日期（`perPerson` 映射）、错误 | 默认只勾选当前人员；勾选两人及以上时显示每人"单独设置日期"；选"仍在境外"禁用并清空返回日期；保存前做 V1 至 V3 的提前检查，最终以存储结果为准。编辑共享出行并选"只改这一个人"时，目的、备注、目的地和同行人名单只读；编辑打开时由表单算出 `originalShared`（人数最多的日期组，并列取离开日期最早，WF2 第 3 步），保存时与 `newShared`、`overrides` 一起传给 `applyTripChange` |
| `ParticipantPicker` | 未归档的人可选；已归档的人不出现（编辑时已在出行里的已归档的人显示为只读并标"已归档"） | 一个都不勾选时保存提示"请至少选择一位同行人" |
| `PerPersonDates` | 每人 `departureDate`、`returnDate`、`ongoing`；日期与共用日期不同时默认展开 | 展开和折叠不改变值；折叠时使用共用日期 |
| `CountryMultiSelect` | 国家代码列表；选项由 `Intl.DisplayNames` 按当前语言生成，按名称排序 | 可输入文字过滤；已选项显示为标签，可删除；纯键盘可操作 |
| `TripScopeDialog` | `action: 'update' | 'delete'`、参与人列表 | 两个选项，默认焦点在"只改（删）这一个人"；出行只有一个参与人时不显示 |
| `TripChangePreviewDialog` | `preview`（来自 `previewTripChange`）；加载状态、错误 | 分组显示"将改动"（原日期 → 新日期）、"保持不变（日期已单独设置）"、"新增"、"移除"、"冲突"；有冲突时"确认"禁用；预览失败时显示错误并禁用"确认"；提交后禁用按钮 |
| `TripDeleteDialog` | 范围、预览 | 默认焦点"取消"；失败显示"删除失败，数据没有改动" |
| `ComingSoonPanel` | 标签名 | 显示说明文字，不含任何数据 |

## 3. 交互流程

- 添加：打开表单 → 默认勾选当前人员 → 填共用日期和（可选）每人日期 → 保存 → 成功关闭并刷新列表；冲突时提示留在表单里。
- 编辑单人出行：保存即应用。编辑共享出行：保存 → `TripScopeDialog` → `TripChangePreviewDialog` → 确认。
- 删除：点"删除" → 单人出行直接确认；共享出行先选范围 → 预览 → 确认。
- 筛选和搜索只在界面内存里做，不调用存储接口之外的任何东西。

## 4. 表单校验

| 字段 | 提前检查（界面） | 最终检查 |
|---|---|---|
| 同行人 | 至少一人 | V3 |
| 离开日期、返回日期 | 返回日期不早于离开日期；不是"仍在境外"时返回日期必填 | V1、V2 |
| 目的地 | 不重复，必须是国家列表里的项 | V7 |
| 目的、备注 | 字数提示（目的 200、备注 2000） | V8 |
| 重叠和归档 | 保存后由存储层返回冲突的人和出行；整次操作一个事务 | V4、V5、V9 |

## 5. 与存储接口的衔接

- 保存：`saveTrip`；编辑和删除：先 `previewTripChange`，用户确认后 `applyTripChange`；列表：`listTrips(filter)`。
- 所有失败只经 `logErrorCode` 输出错误代码；界面提示用整句文案（两种语言各一套）。
- 保存、编辑、删除成功后，计算缓存按 `DataChanged` 的 `profileIds` 失效。

## 6. 可访问性和布局

- 表单字段都有标签和错误说明（`aria-describedby`）；对话框打开时焦点在第一个字段，关闭后回到触发按钮。
- 标签、状态和已归档标记都用图标加文字，不只靠颜色。
- 360 px 宽度下不横向滚动；触摸目标不小于 44×44 px。
- 纯键盘可以完成"添加共享出行"和"取消删除"。

## Sources

- `functional-spec.md`（本阶段）和 `functional-design-questions.md` Q1 至 Q6
- U1 `apps/web/src/features/trips/`，U2 `apps/web/src/app/AppContext.tsx`
- `inception/refined-mockups/mockups.md` 的出行页

## Assumptions & Open Questions

None.
