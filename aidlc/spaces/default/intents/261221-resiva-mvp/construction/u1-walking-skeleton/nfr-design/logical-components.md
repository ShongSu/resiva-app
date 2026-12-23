# U1 u1-walking-skeleton — 逻辑组件（Logical Components）

依据：`security-design.md`、`performance-design.md`（本目录）、`construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`。

整个应用是一个静态网页应用，全部运行在用户设备的浏览器里。下面列出 U1 涉及的逻辑组件、它们所在的代码包、出错时的影响范围，以及适用的非功能设计。

## 1. 组件清单

| 组件 | 代码包 | 职责 | 出错时的影响范围 | 适用的设计 |
|---|---|---|---|---|
| 日历日工具 | `packages/domain` | ISO 日期与整数天数互换、加减、五年前/后同一天 | 所有计算 | 纯函数、边界 lint 规则、黄金测试 |
| 计算核心（ResidencyEngine） | `packages/domain` | 每日状态归一、PR 计算、`countFullDaysAbroad`、规则定义 | 结果卡片 | 纯函数；单遍扫描（performance-design 1） |
| 契约类型和结构 | `packages/domain` | 实体类型、zod 结构、存储接口定义、错误类型 | 全部 | 运行时校验（security-design 3） |
| 事实存储实现 | `packages/persistence` | Dexie 数据库、C1 实现、数据格式升级、`DataChanged` 发布 | 全部数据 | 单事务写入、读出再校验、升级失败回滚 |
| 设置存储实现 | `packages/persistence` | C5 实现 | 语言、主题、引导标记 | 同上 |
| 计算缓存 | `apps/web` | 按人员缓存结果、订阅通知 | 只影响显示速度 | 只在内存（performance-design 2） |
| 界面 | `apps/web`、`packages/ui` | 页面、组件、路由 | 单个页面 | 路由拆分、骨架占位、无障碍 |
| 文案 | `packages/i18n` | 两套文案 | 文字显示 | 键一致性测试 |
| 离线外壳 | `apps/web`（vite-plugin-pwa） | Service Worker、安装清单、后台更新 | 离线可用性 | 只缓存应用文件，不缓存个人数据 |
| CSP 插件 | `apps/web` 构建配置 | 按模式生成 CSP meta 标签 | 全部页面 | security-design 1 |
| 测试数据 | `packages/test-fixtures` | 虚构人员、规模数据生成、黄金测试数据 | 只影响测试 | 只用虚构数据 |

## 2. 依赖方向

```mermaid
flowchart LR
  WEB["apps/web"] --> UI["packages/ui"]
  WEB --> I18N["packages/i18n"]
  WEB --> PERS["packages/persistence"]
  WEB --> DOM["packages/domain"]
  PERS --> DOM
  UI --> I18N
  FIX["packages/test-fixtures"] --> DOM
```

<!-- Text fallback: apps/web 依赖 packages/ui、packages/i18n、packages/persistence 和 packages/domain。packages/persistence 依赖 packages/domain（实现其中定义的存储接口）。packages/ui 依赖 packages/i18n。packages/test-fixtures 依赖 packages/domain。packages/domain 不依赖任何其他包。 -->

`packages/domain` 不依赖任何其他包；违反时 lint 失败（security-design 9）。

## 3. 失败域

| 失败 | 影响 | 处理 |
|---|---|---|
| IndexedDB 打不开或读出数据损坏 | 无法显示任何数据 | 整页"无法读取本地数据"，附"重试"；不删除数据 |
| 单次写入失败 | 这一次操作 | 整体回滚，表单内容保留，提示"保存失败，数据没有改动" |
| 数据格式升级失败 | 新版本无法使用 | 回滚升级，原数据不变，整页提示 |
| 计算抛出意外错误 | 一张结果卡片 | 卡片显示"暂时无法计算"和错误代码，其他页面照常可用（React 错误边界包住结果卡片） |
| Service Worker 注册失败 | 离线不可用 | 在线仍可正常使用；设置里显示"离线功能不可用" |

## Sources

- `security-design.md`、`performance-design.md`
- `construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`
- `construction/u1-walking-skeleton/functional-design/functional-spec.md`
- `inception/domain-design/components.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
