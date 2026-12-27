# Technology Stack

## 语言与运行时

- TypeScript ~6.0.3，严格模式（`tsconfig.base.json`：strict、ES2022、Bundler 解析，含 `noUnusedLocals`、`noUnusedParameters`、`noImplicitOverride`）。
- Node 22.x（`.nvmrc`，`engines.node`）。
- 脚本为 `.mjs`；词表为 JSON。

## 框架与库

| 名称 | 版本 | 用途 |
|---|---|---|
| React / react-dom | ^19.3.1 | 界面 |
| react-router | ^7.18.8 | 路由 |
| i18next / react-i18next | ^27.2.16 / ^18.0.4 | 国际化 |
| Dexie | ^4.4.7 | IndexedDB 封装，仅 `packages/persistence` 使用 |
| zod | ^4.6.7 | 实体、输入、备份行校验（`zod-config.ts` 须最先导入，关闭无 eval 模式） |
| Tailwind CSS | ^3.4.19 | 样式（加 PostCSS、autoprefixer） |
| @radix-ui/* | 随 `packages/ui` | 无障碍基础组件 |
| class-variance-authority、clsx、tailwind-merge | 见各包 | 样式组合 |
| lucide-react | ^1.94.0 | 图标 |

## 构建与工具

- Vite ^8.4.5、`@vitejs/plugin-react` ^6.3.1、`vite-plugin-pwa` ^2.0.0（Workbox 预缓存，无 runtimeCaching）。
- 构建目标：`es2022`、`chrome111`、`edge111`、`firefox114`、`safari16.4`；不出源码映射。
- ESLint ^10.17.0（typescript-eslint ^8.77.0、eslint-plugin-react-hooks ^7.1.1）、Prettier ^3.10.3。

## 测试

- Vitest ^5.1.2 与 `@vitest/coverage-v8`，六个项目：domain、persistence、i18n、scripts、ui、web。
- jsdom ^31.3.0、`@testing-library/react` ^16.3.3、`@testing-library/user-event`、`@testing-library/jest-dom` ^8.0.0、`fake-indexeddb` ^6.2.9。
- Playwright ^1.66.1（四个项目：`chromium-mobile`、`chromium-desktop`、`firefox-desktop`、`webkit-mobile`）、`@axe-core/playwright` ^4.14.1。

## 部署与托管

没有部署流水线，没有后端。托管方式未定（见 `code-quality-assessment.md`）。

依赖的完整关系见 `dependencies.md`。
