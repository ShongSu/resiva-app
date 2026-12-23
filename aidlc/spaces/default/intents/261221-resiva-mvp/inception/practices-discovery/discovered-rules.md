# Resiva — 硬性规则

> 只收录产品负责人明确提出的硬性约束。来源：原始请求和可行性阶段回答 Q6（`ideation/feasibility/constraint-register.md` C-O02，`raid-log.md` R-08、D-03），以及实践发现访谈 Q8（选择 B、C、D）。

## Mandated

- ALWAYS 本项目的代码托管、提交、推送和 CI 只使用个人 GitHub 账号 Shongsu（与 ./escape-ottawa 项目相同），仓库本地身份为 Shongsu <chinhouu1992@gmail.com>，SSH 密钥为 ~/.ssh/id_ed25519_personal

## Forbidden

- NEVER 在本项目中使用公司 GitHub 账号（dibts3.ghe.com / pengyu.chen）
- NEVER 使用 `gh` 命令行操作本项目（它登录的是公司账号）
- NEVER 引入付费服务、统计、追踪或外部脚本，除非产品负责人明确批准
- NEVER 在仓库或测试数据里放真实个人数据
