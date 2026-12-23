# Resiva — 工作单元依赖关系（Unit of Work Dependency）

依据：`unit-of-work.md`（本目录）、`inception/domain-design/components.md`、`inception/domain-design/decisions.md`、`inception/requirements-analysis/requirements.md`、`inception/user-stories/stories.md`。本文只描述依赖关系的结构，不规定开发顺序；先做哪个由 Delivery Planning 决定。

依赖的含义：如果 A 依赖 B，就表示 A 的代码或测试需要 B 已完成的代码才能构建或通过。

## 依赖边

```yaml
units:
  - name: u1-walking-skeleton
    kind: ui
    depends_on: []
  - name: u2-household-profiles
    kind: ui
    depends_on: [u1-walking-skeleton]
  - name: u3-travel-ledger
    kind: ui
    depends_on: [u1-walking-skeleton]
  - name: u4-citizenship-results
    kind: ui
    depends_on: [u1-walking-skeleton, u2-household-profiles]
  - name: u5-planner
    kind: ui
    depends_on: [u3-travel-ledger, u4-citizenship-results]
  - name: u6-reports-backup
    kind: ui
    depends_on: [u2-household-profiles, u3-travel-ledger, u4-citizenship-results, u5-planner]
  - name: u7-import-calendar
    kind: ui
    depends_on: [u3-travel-ledger, u4-citizenship-results]
  - name: u8-release
    kind: packaging
    depends_on: [u2-household-profiles, u3-travel-ledger, u4-citizenship-results, u5-planner, u6-reports-backup, u7-import-calendar]
```

## 依赖图

```mermaid
flowchart TD
  U1["U1 最薄端到端版本"] --> U2["U2 家庭档案"]
  U1 --> U3["U3 出行记录"]
  U1 --> U4["U4 入籍与结果说明"]
  U2 --> U4
  U3 --> U5["U5 规划"]
  U4 --> U5
  U2 --> U6["U6 报告与备份"]
  U3 --> U6
  U4 --> U6
  U5 --> U6
  U3 --> U7["U7 导入与日历"]
  U4 --> U7
  U2 --> U8["U8 发布准备"]
  U3 --> U8
  U4 --> U8
  U5 --> U8
  U6 --> U8
  U7 --> U8
```

<!-- Text fallback: 箭头表示"被依赖 → 依赖者"。U1 是唯一的起点。U2 和 U3 只依赖 U1。U4 依赖 U1 和 U2。U5 依赖 U3 和 U4。U6 依赖 U2、U3、U4、U5。U7 依赖 U3 和 U4。U8 依赖 U2 到 U7 全部。图中没有循环。 -->

## 各依赖的原因

| 依赖 | 原因 |
|---|---|
| U2 → U1 | 需要 U1 的项目结构、存储接口、人员实体和 PR 身份区间 |
| U3 → U1 | 需要 U1 的 Trip 和 TripParticipation 两层结构、单人出行表单 |
| U4 → U1 | 需要 U1 的每日状态归一和 PR 计算 |
| U4 → U2 | 入籍计算需要完整的身份时间线（PR 之前的临时居民身份）、排除期、例外和证件 |
| U5 → U3 | 计划转实际时要新建共享出行，用到 U3 的原子化共享保存 |
| U5 → U4 | 对比结果要覆盖 PR 和入籍两条规则，以及"需要确认"的判断 |
| U6 → U2、U3、U4、U5 | 备份和恢复必须包含全部数据（档案、出行、计划和情景）；报告要包含两条规则的结果和说明 |
| U7 → U3 | 导入写入共享出行，并复用重叠检查 |
| U7 → U4 | 日历展示每日状态，月汇总要和两条规则的结果一致 |
| U8 → U2 至 U7 | 发布走查覆盖全部功能 |

## 集成点

所有单元在同一个应用里，彼此之间通过代码中的接口调用，不经过网络。

| 集成点 | 提供方 | 使用方 | 方式 |
|---|---|---|---|
| 事实存储接口（人员、身份、覆盖、出行、特殊情况、证件） | U1 建立，U2、U3 扩充 | U4、U5、U6、U7 | 同步调用存储接口 |
| 计算核心：输入事实快照、评估日期和规则版本，输出结果 | U1（PR）、U4（入籍、状态判断） | 界面层、U5、U6、U7 | 同步调用纯函数 |
| 事实变化通知（用于让计算缓存失效） | U1 | 界面层、U4、U5 | 应用内事件 |
| 计划存储接口 | U5 | U6（备份和恢复） | 同步调用 |
| 备份数据格式（带版本号的 JSON） | U6 | 以后的版本迁移、P1 原生应用 | 共享数据格式 |
| CSV 出行格式 | U7（导入）、U6（导出） | 用户 | 共享数据格式 |

## 可以并行的单元

没有依赖关系的单元可以同时开发，各自在一份独立的项目副本里进行，测试只依赖它们各自依赖的单元：

- U2 和 U3：都只依赖 U1。
- U5 和 U7：都依赖 U3 和 U4，但彼此之间没有依赖。
- U4 和 U3：U4 依赖 U1 和 U2，与 U3 之间没有依赖。

满足依赖关系的开发顺序有不止一种，具体选哪一种由 Delivery Planning 决定。

## 最薄端到端版本

U1 是依赖图里唯一的起点，按团队实践就是那个最薄的端到端版本。它不依赖任何其他单元，自己就能从头跑到尾：

1. 打开应用，选语言，看隐私说明，建第一个人并填写 PR 获批日期；
2. 录入记录覆盖区间和一次实际出行；
3. 总览上显示由真实计算核心算出的 PR 居住义务结果；
4. 断网刷新后数据仍在，结果仍能计算；
5. CI（lint、类型检查、测试、覆盖率、构建）和 Playwright 端到端测试通过。

后面的单元都在 U1 已经跑通的基础上扩展功能。
