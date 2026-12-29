# Technology Stack

版本取自各 `package.json` 的声明范围，没有运行过 `npm ls`，所以不是实际安装的版本。各包对哪个库的使用见 `dependencies.md`。

## 语言与运行时

- TypeScript `~6.0.3`，严格模式；`.mjs` 脚本；JSON 词表。
- Node 22.x（`engines.node`，`.nvmrc`）。
- 浏览器端：IndexedDB、Service Worker、Web Worker。

## 前端

| 技术 | 版本 | 用途 |
|---|---|---|
| React、react-dom | `^19.3.1` | 界面 |
| react-router | `^7.18.8` | 路由 |
| i18next、react-i18next | `^27.2.16`、`^18.0.4` | 国际化 |
| Tailwind CSS | `^3.4.19` | 样式（加 PostCSS、autoprefixer） |
| Radix（经 `@resiva/ui`） | checkbox `^1.4.6`、dialog `^1.3.6`、label `^2.1.21`、slot `^1.5.4` | 无样式基础组件 |
| lucide-react | `^1.94.0` | 图标 |
| class-variance-authority、clsx、tailwind-merge | `^0.7.1`、`^2.1.1`、`^3.7.3` | 样式组合 |

## 数据与校验

| 技术 | 版本 | 用途 |
|---|---|---|
| Dexie | `^4.4.7` | IndexedDB 封装，只在 `@resiva/persistence` 使用 |
| zod | `^4.6.7` | 实体、输入、备份行校验 |

## 构建与 PWA

Vite `^8.4.5`、`@vitejs/plugin-react ^6.3.1`、`vite-plugin-pwa ^2.0.0`。各包不单独构建，以源码入口被直接引用。

## 测试与质量

- Vitest `^5.1.2`（`@vitest/coverage-v8`，jsdom `^31.3.0`，六个项目：domain、persistence、i18n、scripts、ui、web）。
- `@testing-library/react ^16.3.3`、`@testing-library/user-event ^14.6.15`、`@testing-library/jest-dom ^8.0.0`、`fake-indexeddb ^6.2.9`。
- Playwright `^1.66.1`、`@axe-core/playwright ^4.14.1`。
- ESLint `^10.17.0`、typescript-eslint `^8.77.0`、eslint-plugin-react-hooks `^7.1.1`、Prettier `^3.10.3`。

## 持续集成

GitHub Actions：`ci.yml`（推送到 `main` 或手动）、`cross-browser.yml`（每周，四个浏览器项目）。没有部署流水线。流程见 `code-quality-assessment.md`。
