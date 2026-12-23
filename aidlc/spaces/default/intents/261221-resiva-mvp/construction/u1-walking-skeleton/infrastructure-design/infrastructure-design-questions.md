# Infrastructure Design — U1 u1-walking-skeleton — 澄清问题

输入：`construction/u1-walking-skeleton/nfr-design/`（performance-design.md、security-design.md、logical-components.md）、`construction/u1-walking-skeleton/nfr-requirements/tech-stack-decisions.md`、`construction/u1-walking-skeleton/functional-design/functional-spec.md`、`inception/domain-design/components.md`、`inception/contract-design/contract-summary.md`、团队实践。

已经定下、不再问的：没有服务器、数据库服务或云资源，应用是纯静态文件，个人数据只在用户浏览器的 IndexedDB 里；托管服务和部署方式暂不决定（团队实践 Deployment）；CI 用个人账号 Shongsu 仓库的 GitHub Actions，推送到 `main` 后运行（团队实践 Way of Working）；不做远程错误上报和统计（NFR1、NFR12）；只用免费服务。

## Q1. [CI] 端到端测试在 CI 里跑哪些浏览器？

背景：仓库先设为私有。GitHub 免费账号的私有仓库每月有 2,000 分钟的 Actions 时间。三种浏览器引擎都跑，每次推送约多花 3 到 5 分钟。

A. 每次推送都跑 Chromium、Firefox、WebKit 三种引擎
B. 每次推送只跑 Chromium；每周一次定时任务跑三种引擎，也可以手动触发
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q2. [CI] CI 构建出的应用文件要保存吗？

背景：托管还没选定。保存构建产物后，可以从 GitHub 下载，在本地或家人设备上用静态文件服务器打开试用。

A. 每次成功构建都把 `dist` 上传为 Actions 构建产物，保留 7 天
B. 不保存，需要时在本地自己构建
C. Not yet defined
X. Other (please specify)

[Answer]: B

## Q3. [监控] 没有远程上报，应用怎么发现问题？

背景：NFR1 和 NFR12 不允许发出任何数据。出了问题只能靠用户（你和家人）反馈。

A. 只靠 CI 和测试；应用里不加额外的诊断功能
B. 在设置里加一个"诊断信息"区：显示应用版本、数据格式版本、持久存储状态、离线功能是否可用，以及最近几条错误代码（只存在本机，不含个人数据），可以复制给你看
C. Not yet defined
X. Other (please specify)

[Answer]: A

## Consolidated Summary Confirmation

- Q1：每次推送到 `main` 时，端到端测试只跑 Chromium；另设每周一次的定时工作流跑 Chromium、Firefox、WebKit 三种引擎，也可以在 GitHub 网页上手动触发。
- Q2：CI 不保存构建出的 `dist`；需要试用时在本地运行构建和 `vite preview`。
- Q3：不在应用里加诊断功能；问题靠 CI、测试和你与家人的反馈发现。

Does this all look correct before I generate the artifact?

Looks correct
Request changes

[Answer]: Looks correct
