# 发布清单

公开发布必须由产品负责人明确批准，并满足 PRD 第 12 节的发布标准。发布分两步：先给家人自用，再公开。

## 家人自用的前提

家人在自己的手机上安装和使用，需要一个 HTTPS 网址。所以"家人自用"要等托管选定。在那之前，只能由产品负责人在自己的设备上用本地生产构建（`vite preview`）试用。

## 清单

- [ ] 根 `package.json` 的 `version` 改为发布版本并提交。
- [ ] 本地 `npm run verify` 通过。
- [ ] 推送后 CI 通过。
- [ ] 在发布提交上手动触发一次 `cross-browser.yml` 并通过（不用更早的每周结果）。
- [ ] 性能实测：运行 `npm run perf`，结果写进 `performance.md`；未达标的项由产品负责人决定。
- [ ] 回滚核对：运行 `npm run rollback-check`，结果写进 `rollback-check.md`；Firefox 和 WebKit 在装好浏览器的机器上补跑。
- [ ] 两次构建比较：运行 `node scripts/compare-builds.mjs`，结果写进 `build.md`。
- [ ] 公开仓库前扫描：运行 `node scripts/scan-repo.mjs`，逐条确认命中项无害。
- [ ] 公开仓库前处理工作流记录：扫描脚本跳过 `aidlc/` 和 `.kiro/`，但这两个目录已提交，其中的项目规则和审计记录写有个人账号信息。公开前由产品负责人决定：从公开仓库里移除这两个目录（并清理历史），或删去其中的个人信息。
- [ ] 无障碍走查：完成 `accessibility-walkthrough.md`。
- [ ] 兼容走查：完成 `compatibility-walkthrough.md`。
- [ ] 规则核实：产品负责人对照官方来源填写 `docs/rules/rules-verification.md`；通过的规则改 `boundaryStatus` 和 `reviewedOn`，未通过的保留 `pending`。
- [ ] 界面和图标没有仿政府标识。
- [ ] **选定免费托管**（托管只能用免费服务）。选定后才能进行家人自用和公开发布。
- [ ] 托管选定后：按 `hosting-checklist.md` 检查 HTTPS 和响应头；不能设置响应头时，在发布说明里写明点击劫持风险。
- [ ] 发布说明 `release-notes.md` 定稿。
- [ ] 打标签 `v<版本>` 并推送（使用项目指定的个人 GitHub 账号的 SSH，不使用 `gh`）。
- [ ] 家人自用一段时间，没有问题后再公开。

## 批准

- 角色：产品负责人
- 日期：
- 结论（批准 / 不批准）：
