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
  fixtures["@resiva/test-fixtures"] -.types only.-> domain
```

文字回退：`web` 依赖 `domain`、`persistence`、`i18n`、`ui`，开发时另依赖 `test-fixtures`；`persistence` 依赖 `domain`；`ui` 依赖 `domain` 和 `i18n`；`test-fixtures` 只引用 `domain` 的类型；`domain` 的开发依赖里有 `test-fixtures`，运行时不依赖其他内部包。

各包以 `exports: ./src/index.ts` 暴露源码。方向由 ESLint 强制（见 `code-quality-assessment.md`）。

## 外部运行时依赖（按使用位置）

| 包 | 使用者 |
|---|---|
| `zod` | `domain`、`persistence` |
| `dexie` | `persistence`（仅此处） |
| `react`、`react-dom` | `web`、`ui` |
| `react-router` | `web` |
| `i18next` | `i18n`、`ui`、`web` |
| `react-i18next` | `ui`、`web` |
| `@radix-ui/*`、`class-variance-authority`、`clsx`、`tailwind-merge` | `ui` |
| `lucide-react` | `ui`、`web` |

版本见 `technology-stack.md`。

## 开发依赖

Vite 与插件、TypeScript、ESLint 系列、Prettier、Vitest 系列、Testing Library、`fake-indexeddb`、jsdom、Playwright、`@axe-core/playwright`、Tailwind 与 PostCSS 都在根或 `apps/web` 的 `devDependencies`。

## 供应链检查

`npm run audit:check` 和 `npm run licenses:check` 在 `verify` 和 CI 里运行，由 `scripts/` 下的脚本实现。

## 外部服务

无后端、无统计、无外部脚本。官方链接（例如 OAS 的两个来源链接 `OAS_SOURCE_LINKS`）经 `OfficialLink` 组件打开。
