# U3 u3-travel-ledger — 技术栈决定（Tech Stack Decisions）

依据：U1、U2 的技术栈决定（已建成并通过 `npm run verify`：Node.js 22、npm workspaces、React、Vite、Tailwind、shadcn/ui、React Router、Dexie、zod、i18next、Vitest、React Testing Library、Playwright、axe）、`construction/u3-travel-ledger/functional-design/functional-spec.md`、`inception/requirements-analysis/requirements.md`。

U3 不引入新的依赖，沿用已有的技术栈和项目结构。本阶段没有需要产品负责人决定的新问题。

| 层 | 选择 | 说明 | 来源 |
|---|---|---|---|
| 存储 | Dexie，本地数据格式不变（版本 2）；不新增表和索引 | `trips`、`tripParticipations` 已有按 `tripId`、`profileId` 的索引；U3 只改仓储方法 | functional-spec 第 5 节 |
| 校验 | zod（U1 的出行结构：参与人 `returnDate` 改为"字符串或 `null`"，目的地改为国家代码列表）；新增细分代码 `DUPLICATE` | 写入用新的严格结构（目的地必须是国家代码）；读出用宽松的结构（目的地接受旧的自由文本，见 NFR11.4），其余字段读出后仍校验；两套结构都放在 `packages/domain` | functional-spec 第 3 节 |
| 国家列表 | 设备自带的 `Intl.DisplayNames`（type `region`）按当前语言生成名称；国家代码清单作为一个小的静态列表放在 `packages/domain`（两位大写 ISO 3166-1 代码），不引入依赖 | 无网络请求；不同浏览器的名称可能略有差异，以代码为准 | Q5、NFR1.4 |
| 界面 | 复用 `packages/ui` 的 Dialog、Checkbox、Select、DateField 等；国家多选用现有组件组合（输入过滤加标签），不引入新组件库 | 360 px 下用卡片，不小于 768 px 用表格 | frontend-components |
| 测试 | Vitest 和 fake-indexeddb（存储）、React Testing Library（组件）、Playwright（关键流程端到端） | 沿用已有配置 | 团队实践 Testing Posture |

## 其他技术栈要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR4.3 | U3 新界面（出行页的三个标签、表格和卡片、添加和编辑表单、国家多选、"改谁"对话框、预览对话框、删除确认框）以 WCAG 2.2 AA 为目标：键盘可完成全部操作，对话框打开时焦点在第一个字段、关闭后回到触发按钮，"进行中""已归档""即将推出""冲突"都是图标加文字 | Playwright 加 axe 扫描出行页和各个对话框，无严重问题；纯键盘完成"添加共享出行"和"取消删除" | NFR4 |
| NFR10.4 | 新增代码同样通过边界 lint 规则：校验、重叠判断、原共用日期的计算、预览逻辑放在 `packages/domain`，存储实现和人员、时间、国家、状态的筛选在 `packages/persistence`（`listTrips`；"全部家人"没有 `profileId` 索引可用，按参与记录全表读取，规模见 NFR7.3），搜索文字的匹配在 `apps/web` | CI lint | NFR10 |
| NFR11.3 | U3 的全部界面文字同时提供 en-CA 和 zh-Hans，两套文案的键一致；带人数、日期、国家名称的句子用整句插值，不拼接片段 | 文案键一致性测试和整句测试 | NFR11、FR19 |
| NFR13.3 | 仓储通过构造函数接收 `today()`（日历日）和 `now()`（`createdAt`、`updatedAt` 的时间戳），仓储和校验代码不直接调用 `Date.now()` 或 `new Date()`；`apps/web` 在组装时传入真实的时钟，测试传入固定值。"进行中"的出行在时间筛选里按仓储的 `today()` 算到今天，`TripFilter` 不加"今天"字段。`packages/persistence/src` 的 ESLint 规则要扩展到禁止这两个调用（目前只对 `packages/domain` 生效）；唯一的例外是 `db.ts` 里的默认时钟 `defaultNow`，`apps/web` 的组装文件 `main.tsx` 要同时传入 `today` 和 `now`，不再依赖默认值，这样默认时钟只留给没有注入时的测试以外的路径使用并可删除；U2 的 NFR13.2 同样适用 | ESLint 规则和单元测试（固定时钟下 `createdAt`、`updatedAt` 和 `FUTURE_DATE` 结果确定） | NFR13 |
| NFR14.3 | 全项目行覆盖率仍不低于 80%；`packages/domain/src` 不低于 95%，这个门槛目前只写在文档里，U3 的代码生成要在 `vitest.config.ts` 的 `coverage.thresholds` 里为 `packages/domain/src/**` 加上 95% 的行覆盖门槛（这是计划里写明的配置改动，不是为了让某一步通过而调低阈值）；U3 的校验规则 V1 至 V9 和场景 T1 至 T33 都有测试 | CI 覆盖率检查 | NFR14 |
| NFR11.4 | 国家名称：国家代码清单放在 `packages/domain`，是 ISO 3166-1 的有效代码（不含已废弃代码），用 `Intl.Collator` 按当前语言排序；测试断言"清单里每个代码在 en-CA 和 zh-Hans 下都能解析出与代码不同的名称"（`Intl.DisplayNames` 遇到不认识的代码会返回代码本身），但不断言具体的名称文字，因为不同浏览器的名称可能略有差异。U1 存下来的自由文本 `destinations`（不是有效国家代码的旧值）读出时不报错，列表里原样显示，编辑时在国家多选里显示为"未识别：原文"标签，用户必须删除或替换后才能保存（V7） | 单元测试和组件测试 | Q5、NFR11 |

## Sources

- `construction/u3-travel-ledger/functional-design/functional-spec.md`、`frontend-components.md`
- `inception/requirements-analysis/requirements.md`
- `inception/contract-design/contract-summary.md`
- `inception/practices-discovery/team-practices.md`

## Assumptions & Open Questions

None.
