# U1 u1-walking-skeleton — 安全要求（Security Requirements）

依据：`inception/requirements-analysis/requirements.md`（NFR1、NFR2、NFR3、NFR10、NFR12）、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`、`aidlc/spaces/default/memory/project.md`（Mandated、Forbidden）、团队实践、本阶段 `nfr-requirements-questions.md` Q4。

## 1. 威胁模型

Resiva 只在用户自己的设备上运行，没有服务器、账号和网络 API（requirements 第 4 节）。保护对象是家人的身份日期和出行记录。

| 威胁 | 例子 | 对应要求 |
|---|---|---|
| 数据离开设备 | 引入的第三方脚本或依赖把数据发出去 | NFR1.1、NFR1.2、NFR2.1 |
| 注入脚本 | 昵称或备注中含 `<script>`，显示时被执行 | NFR2.2、NFR2.3 |
| 恶意或有漏洞的依赖 | 供应链攻击 | NFR2.4、NFR2.5 |
| 本设备上的其他人查看 | 家人共用的电脑 | NFR3.1 |
| 浏览器清除数据 | 清除网站数据、无痕模式 | NFR3.2 |
| 敏感数据进入日志 | 调试时把人员数据打到控制台 | NFR12.1 |
| 使用错误的 GitHub 账号 | 提交被推到公司账号 | NFR10.2 |

不适用：身份认证、授权、多租户隔离、会话管理（没有账号和服务器）。

## 2. 要求

| ID | 要求 | 验证方式 | 来源 |
|---|---|---|---|
| NFR1.1 | 应用不发出任何包含人员、身份或出行数据的网络请求；首次加载后，除了检查应用更新，不发出任何请求 | Playwright 端到端测试记录全部网络请求，断言没有发往本站以外的请求，请求中也不含测试人员的昵称和日期 | NFR1、AC1.4.2 |
| NFR1.2 | 不引入统计、追踪、广告、外部字体、外部图标或任何外部脚本 | 代码审阅；CSP 会阻止外部资源（NFR2.1） | NFR1、project.md Forbidden |
| NFR2.1 | 在 `index.html` 里用 meta 标签设内容安全策略：`default-src 'self'`；`script-src 'self'`（不允许内联脚本和 eval）；`connect-src 'self'`；`img-src 'self' data:`；`style-src 'self'`（构建工具需要时允许必要的样式例外，并写明原因）；`object-src 'none'`；`base-uri 'self'`；`form-action 'self'` | 端到端测试中浏览器控制台没有 CSP 违规；构建产物检查 | NFR2、Q4 |
| NFR2.2 | 所有用户输入的文字（昵称、备注）只作为文本显示，不作为 HTML 插入；代码中禁止 `dangerouslySetInnerHTML` | ESLint 规则禁止该写法 | NFR2 |
| NFR2.3 | 所有写入存储的数据先经过 zod 结构校验；从本地数据库读出的数据也再校验一次，不通过时按存储故障处理，不显示错误的结果 | 单元测试：非法输入返回 `VALIDATION_FAILED` | NFR2、契约 Q2 |
| NFR2.4 | 依赖版本由 `package-lock.json` 锁定；CI 用 `npm ci` 安装 | CI 配置 | NFR2、Q1、Q4 |
| NFR2.5 | CI 运行 `npm audit --audit-level=high`，有高危或严重漏洞时 CI 失败；开启 GitHub 免费的 Dependabot 漏洞提醒 | CI 配置；仓库设置 | NFR2、Q4 |
| NFR2.6 | 代码和配置里没有任何密钥或令牌；本项目本身也不需要密钥 | 代码审阅 | NFR2 |
| NFR2.7 | 托管网站必须使用 HTTPS（选定托管时落实） | U8 发布检查 | NFR2 |
| NFR3.1 | 引导和设置里说明：浏览器存储不等于加密，建议开启设备锁屏 | 端到端测试检查文字存在 | NFR3、FR18.1 |
| NFR3.2 | 首次保存数据后申请持久存储；被拒时只在设置里显示状态，不承诺数据一定保留 | 单元测试（模拟浏览器接口） | FR18.1、契约 Q7 |
| NFR10.1 | 计算包 `packages/domain` 不引用界面、存储、浏览器 API 或 Capacitor，由 ESLint 边界规则检查 | CI 中 lint 失败即阻止 | NFR10、团队实践 |
| NFR10.2 | 所有提交、推送和 CI 只用个人 GitHub 账号 Shongsu；仓库本地身份为 Shongsu <chinhouu1992@gmail.com>，SSH 密钥 `~/.ssh/id_ed25519_personal`；不使用 `gh` 命令行 | 提交前检查 `git config user.email` | project.md Mandated、Forbidden |
| NFR12.1 | 代码里不用 `console.log` 输出人员、身份或出行数据；不做远程错误上报 | ESLint 禁止 `console.log`（允许 `console.error` 输出不含数据的错误代码） | NFR12 |
| NFR12.2 | 测试数据只用虚构人物，仓库中不出现真实个人数据 | 代码审阅 | project.md Forbidden、NFR14 |
| NFR12.3 | 敏感数据不进入网址（例如路由里只用随机 id，不用昵称或日期） | 代码审阅 | PRD 9.1 |

## 3. 说明

- U1 还没有文件导入和备份；导入文件的大小上限和结构校验在 U6、U7 加入（requirements 第 6 节）。
- 选择 meta 标签设 CSP（Q4），是因为托管服务还没选定；选定托管后，可以再用响应头补充 meta 标签无法设置的指令（例如 `frame-ancestors`）。

## Sources

- `inception/requirements-analysis/requirements.md`：NFR1、NFR2、NFR3、NFR10、NFR12
- `construction/u1-walking-skeleton/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`
- `aidlc/spaces/default/memory/project.md`
- [Q1] npm workspaces；[Q4] meta 标签 CSP、lockfile、npm audit 失败即阻止、Dependabot

## Assumptions & Open Questions

None.
