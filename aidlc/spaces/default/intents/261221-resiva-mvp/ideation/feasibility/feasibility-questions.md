# Feasibility & Constraints — 澄清问题

输入：`ideation/intent-capture/intent-statement.md`（已批准）和原始 PRD（`docs/requirements/resiva-prd-v1.0.md`）。PRD 已说明不接入任何外部系统、不用后端、不用 AWS，这些不再重复问。

## Q1. [合规] 计算规则的正确性由谁、在什么时候核对？

背景：PRD 要求发布前确认专家审阅和精确的法律边界（D-06），并用官方示例和 IRCC 计算器核对测试用例；而你在上一阶段确认只有你一人参与。上一阶段的审阅也指出了这个出入（R-01）。

A. 由你自己对照官方来源（IRPA 第 28 条、IMM 5444、CIT 0407、IRCC 计算器）核对，产品里清楚标注"非法律意见、仅供参考"；不请外部专家
B. MVP 阶段由你自己核对；公开发布前再请一位持牌移民顾问或律师审阅一次
C. 现在就要找外部专家参与规则设计
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q2. [合规] 隐私法规方面有什么要求？

背景：数据只存在用户设备上，不上传、不建账号、不做统计。加拿大联邦 PIPEDA 和魁北克 Law 25 主要约束收集个人信息的组织；Resiva 不收集数据，但仍需要隐私声明和使用条款。

A. 只需要一份清楚的隐私声明和免责条款，写明数据只在本地、无任何上传
B. A，另外公开发布前请专业人士确认隐私声明和条款
C. Not applicable
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q3. [开发] 你对 PRD 建议的技术栈熟悉程度如何？

背景：PRD 建议 React + TypeScript + Vite + Tailwind、IndexedDB（Dexie.js）、vite-plugin-pwa、i18next、Vitest 和 Playwright。你的另一个项目 `escape-ottawa` 用的是 Next.js + Cloudflare。熟悉程度影响风险评估和学习成本。

A. 都熟悉，按 PRD 建议的技术栈走
B. 熟悉 React/TypeScript，但没用过 PWA、IndexedDB 或 Dexie，接受这部分学习成本
C. 更想沿用 escape-ottawa 的 Next.js 技术栈（以静态导出方式部署）
D. Not yet defined
X. Other (please specify)

[Answer]: B

## Q4. [项目管理] 预算上有什么限制？

背景：PRD 要求 MVP 不需要任何服务器费用。可能的开销只有域名（resiva.app，PRD D-01 要求先确认归属）和静态托管（Cloudflare Pages 免费额度通常够用）。

A. 零预算：只用免费服务；域名先不买，先用托管平台给的免费子域名
B. 只接受域名费用（每年几十加元），其余全部用免费服务
C. 可以接受少量月费（请在 X 中写明上限）
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q5. [项目管理] Web MVP 有没有目标完成时间？

背景：时间决定 PRD 的 P0 内容能不能全部按时完成，还是要排先后。

A. 没有硬性截止日期，做到满足发布标准为止
B. 有一个和家人申请相关的时间点（请在 X 中写明日期和原因）
C. 希望在 3 个月内完成
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Q6. [运维] 代码托管和网站托管用哪些账号？

背景：你要求只用个人 GitHub 账号（与 `escape-ottawa` 相同的 Shongsu），本仓库已按此配置，`gh` 命令行目前登录的是公司账号，不会被使用。CI 和网站托管也需要个人账号。

A. GitHub 仓库和 GitHub Actions 都用个人账号 Shongsu；网站托管用个人的 Cloudflare 账号（Cloudflare Pages）
B. 全部用个人 GitHub：代码、CI 和 GitHub Pages 托管
C. 先只放代码和 CI，网站托管以后再定
D. Not yet defined
X. Other (please specify)

[Answer]: C

## Q7. [开发] 有没有已有的代码或配置要复用？

背景：PRD 的 MVP 不接入任何外部系统。这里只确认会不会从 `escape-ottawa` 等现有项目借用代码或工程配置。

A. 不复用，全新开始
B. 只借鉴 escape-ottawa 的工程配置（比如 lint、CI、密钥扫描 gitleaks），不复用业务代码
C. Not applicable
D. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：计算规则由你自己对照官方来源（IRPA 第 28 条、IMM 5444、CIT 0407、IRCC 计算器）核对，产品中标注"非法律意见、仅供参考"，不请外部专家
- Q2：隐私方面只需一份清楚的隐私声明和免责条款，写明数据只在本地、不上传
- Q3：熟悉 React/TypeScript，没用过 PWA、IndexedDB/Dexie，接受学习成本，按 PRD 建议的技术栈走
- Q4：零预算，只用免费服务；域名 resiva.app 先不买，先用托管平台的免费子域名
- Q5：没有硬性截止日期，做到满足发布标准为止
- Q6：代码和 CI 放在个人 GitHub 账号 Shongsu，网站托管以后再定
- Q7：不复用现有代码或配置，全新开始

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
