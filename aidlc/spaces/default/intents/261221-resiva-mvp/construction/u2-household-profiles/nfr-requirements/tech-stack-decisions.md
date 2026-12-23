# U2 u2-household-profiles — 技术栈决定（Tech Stack Decisions）

依据：U1 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、Playwright、axe）、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/requirements-analysis/requirements.md`。

U2 不引入新的依赖，沿用 U1 已建立的技术栈和项目结构。本阶段没有需要产品负责人决定的新问题。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 存储 | Dexie，本地数据格式升到版本 2，新建 `ruleExceptions`、`exclusionPeriods`、`documents` 三张表（各有 `profileId` 索引） | 使用 U1 的 `migrations` 框架；升级只建表，不改已有数据 | functional-spec 第 5 节 |
| 校验 | zod（U1 已有的实体结构，扩充 U2 的取值和细分错误代码） | 写入前和读出后都校验 | functional-spec 第 3 节 |
| 界面 | 复用 `packages/ui` 的 Dialog、Select、Checkbox、DateField 等；分组折叠用原生 `details`/`summary` | 不引入新组件库 | frontend-components |
| 测试 | Vitest 和 fake-indexeddb（存储、升级）、React Testing Library（组件）、Playwright（关键流程端到端） | 沿用 U1 配置 | 团队实践 Testing Posture |

## 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR4.2 | U2 新界面（身份时间线、特殊情况、证件、管理、两个确认框）以 WCAG 2.2 AA 为目标：键盘可完成全部操作，折叠分组读出展开状态，"估计""已到期""已归档""未核实"都是图标加文字 | Playwright 加 axe 扫描人员详情页和两个确认框，无严重问题 | NFR4 |
| NFR8.2 | 删除人员、归档、所有新增的写操作都在一个 Dexie 事务里完成，失败时整体回滚，不自动重试 | 单元测试模拟中途失败（T14） | NFR8、FR2.3 |
| NFR8.3 | 数据格式从版本 1 升到 2 时，已有数据全部保留；升级失败时整体回滚，原数据不变 | 升级测试（T22） | NFR8、契约 C7 |
| NFR10.3 | 新增代码同样通过边界 lint 规则：校验和重叠判断放在 `packages/domain`，存储实现在 `packages/persistence` | CI lint | NFR10 |
| NFR11.2 | U2 的全部界面文字同时提供 en-CA 和 zh-Hans，两套文案的键一致 | 文案键一致性测试 | NFR11、FR19 |
| NFR13.2 | 存储接口不读系统时间，"今天"由 `apps/web` 传入 | ESLint 规则和单元测试 | NFR13、functional-spec 第 3 节 |
| NFR14.2 | 全项目行覆盖率仍不低于 80%；U2 的校验规则 V1 至 V10 和场景 T1 至 T22 都有测试 | CI 覆盖率检查 | NFR14 |

## Sources

- `construction/u2-household-profiles/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- `inception/practices-discovery/team-practices.md`

## Assumptions & Open Questions

None.
