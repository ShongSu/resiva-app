# 设计系统对照：申请进度卡片和时间线

依据：`requirements.md`、`mockups.md`、`interaction-spec.md`。只用现有组件，不新增设计令牌或颜色（与现有界面一致）。

| 界面部分 | 现有组件 | 来源 | 说明 |
|---|---|---|---|
| 总览卡片 | `Card` | `@resiva/ui` | 与 OAS 卡片同样占满一行 |
| 卡片标题、说明文字 | 现有标题和 `text-muted-foreground` 样式 | `apps/web` 现有卡片 | — |
| 人员详情分组 | 现有 `Section`（`details` + `summary`） | `PersonFormPage.tsx` | 新分组 id `section-applications` |
| 申请卡片列表 | `Card` + `ul`/`li` | 同"证件"分组 | — |
| 行内按钮 | `Button`（`variant="outline"`）、`RowActions` | `@resiva/ui`、`RecordParts.tsx` | — |
| 申请弹窗、结束弹窗 | `FormDialog`、`FormButtons` | `RecordParts.tsx` | 申请弹窗内容较多，可滚动 |
| 删除确认 | `DeleteRecordDialog` | `RecordParts.tsx` | — |
| 登陆询问 | `Dialog` | `@resiva/ui` | 两个按钮 |
| 下拉 | 原生 `select` | 同"证件"类型下拉 | 灰色项用 `disabled` + `aria-disabled` |
| 日期栏 | `DateField` | `@resiva/ui` | `max` 为今天 |
| 文本栏 | `Input`、`Label` | `@resiva/ui` | — |
| 时间线圆点 | 现有图标库 `lucide-react` 的 `Circle` | 已有依赖 | 装饰，`aria-hidden` |
| 状态行（读出结果） | 现有 `role="status"` 段落 | "证件"分组 | — |

不新增依赖（NFR4）。
