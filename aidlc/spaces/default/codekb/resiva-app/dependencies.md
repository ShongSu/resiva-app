# Dependencies

## 内部依赖

```mermaid
flowchart LR
  web["@resiva/web"] --> domain["@resiva/domain"]
  web --> persistence["@resiva/persistence"]
  web --> i18n["@resiva/i18n"]
  web --> ui["@resiva/ui"]
  persistence --> domain
  ui --> domain
  ui --> i18n
  fixtures["@resiva/test-fixtures"] -.只用类型.-> domain
```

文字回退：`web` 依赖 `domain`、`persistence`、`i18n`、`ui`；`persistence` 依赖 `domain`；`ui` 依赖 `domain` 和 `i18n`；`test-fixtures` 只引用 `domain` 的类型；`domain` 不依赖其他内部包。各包以 `exports: ./src/index.ts` 暴露源码，没有包级构建。

方向由 ESLint 强制（见 `code-quality-assessment.md`）：`domain` 不能引用 UI、存储、React、Dexie、Capacitor；`apps/web` 不能直接引用 `dexie`。

## 外部运行时依赖（按使用位置）

| 包 | 使用者 |
|---|---|
| `zod` | `domain`、`persistence` |
| `dexie` | `persistence`（仅此处） |
| `react`、`react-dom`、`react-router` | `web`、`ui` |
| `i18next`、`react-i18next` | `i18n`、`web` |
| `@radix-ui/*`、`class-variance-authority`、`clsx`、`tailwind-merge`、`lucide-react` | `ui`、`web` |

版本见 `technology-stack.md`。

## 外部开发依赖

Vite 与插件、TypeScript、ESLint 系列、Prettier、Vitest 系列、Testing Library、`fake-indexeddb`、jsdom、Playwright、`@axe-core/playwright`、Tailwind 与 PostCSS。

## 供应链检查

- `npm run audit:check` 对照 `docs/security/audit-exceptions.json` 检查审计例外。
- `npm run licenses:check` 检查许可证；`apps/web/src/features/settings/about/licenses.generated.json` 由 `scripts/licenses.mjs` 生成。
- CI 另跑全部依赖的 `npm audit`，只提示不失败。

## 外部服务

无。没有网络调用的后端；官方链接只能经 `OfficialLink` 组件打开（ESLint 禁止直接写 `target="_blank"`）。
