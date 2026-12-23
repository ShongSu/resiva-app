# U2 u2-household-profiles — CI/CD 流水线（CI/CD Pipeline）

依据：U1 建立的 `.github/workflows/ci.yml` 和 `cross-browser.yml`（每次推送跑完整检查，每周跑三种浏览器）、团队实践、`construction/u2-household-profiles/nfr-design/performance-design.md`、`security-design.md`。

## 1. 不变的部分

- 工作流、触发方式、权限、超时、步骤 1 至 11 全部沿用 U1，不改 CI 配置文件。
- 验证命令仍是 `npm run verify`（产品负责人已批准，每个单元的检查点都用它）。
- 直接推送到 `main`，推送后运行 CI；只用个人账号 Shongsu，不用 `gh`。
- 不部署。

## 2. U2 新增的测试如何进入流水线

| 测试 | 位置 | 在哪一步运行 |
|---|---|---|
| 重叠检查、空档、归档检查（纯函数） | `packages/domain/test/` | 步骤 7（Vitest） |
| 存储：U2 的方法、删除事务、V10、版本 1 到 2 升级 | `packages/persistence/test/` | 步骤 7 |
| 文案：键一致（比较时去掉复数后缀）、带 `count` 的英文键都有 `_one` 和 `_other`、整句输出 | `packages/i18n/test/` | 步骤 7 |
| 组件：人员详情六个分组、各表单、删除和归档确认框、日志不含个人数据 | `apps/web/src/features/family/` | 步骤 7 |
| 端到端：添加身份区间、归档后列表和切换器、永久删除流程，以及这些流程的网络和 CSP 检查和 axe 扫描 | `apps/web/e2e/` | 步骤 10（两个 Chromium 视口），每周工作流跑全部浏览器 |

新测试文件放在上述目录中，Vitest 和 Playwright 会自动发现，不需要改配置。覆盖率范围和 80% 门槛不变。

## 3. 数据格式升级的发布注意

- 版本 2 的升级只新建表，回滚方式是代码回滚：`git revert` 后推送，旧版本应用打开版本 2 的数据库时 Dexie 会因版本更高而拒绝打开，所以回滚只在没有家人用过新版本时可行；用过之后应改为再发一个修复版本，不回退数据格式版本。这一点写入 U2 的代码总结。
- U2 发布给家人使用前，先在本地用一份版本 1 的数据（虚构人物）手动打开新版本，确认升级成功。

## Sources

- U1 的 `cicd-pipeline.md`（第 2、3 节）
- `inception/practices-discovery/team-practices.md`
- `construction/u2-household-profiles/nfr-design/performance-design.md`、`security-design.md`

## Assumptions & Open Questions

None.
