# 技术选型：申请进度卡片和时间线

来源：代码知识库 `technology-stack.md`、`domain-design/decisions.md`、`requirements.md` NFR4。

不新增任何依赖，沿用现有技术栈：

| 用途 | 选型 | 理由 |
|---|---|---|
| 数据形状和校验 | 现有 `zod`（`@resiva/domain` 契约） | 与证件等现有契约一致，严格模式拒绝多余栏位（NFR4.3） |
| 本机存储和升级 | 现有 Dexie（IndexedDB） | 现有升级机制支持第 5 版（ADR-004） |
| 界面 | 现有 React、`@resiva/ui`、Tailwind、`lucide-react` | 沿用设计系统（`refined-mockups/design-system-mapping.md`） |
| 文案 | 现有 i18next 词表（en-CA、zh-Hans） | NFR5 |
| 测试 | 现有 Vitest、React Testing Library、fake-indexeddb、Playwright、axe | team.md Testing Posture |
| 性能测量 | 现有 `npm run perf` | NFR8.1 |

不引入加密库、状态管理库或日期库（NFR4、项目规则）。
