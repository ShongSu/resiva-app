# U7 u7-import-calendar — CI/CD 流水线（CI/CD Pipeline）

依据：U1 建立的 `.github/workflows/ci.yml` 和 `cross-browser.yml`（每次推送跑完整检查，每周跑三种浏览器；仓库 `ShongSu/resiva-app` 的 CI 已在 GitHub 上通过）、团队实践、`construction/u7-import-calendar/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`、本 Unit 的 `infrastructure-specification.md` 和 `monitoring-design.md`。

## 1. 不变的部分

- 工作流文件、触发方式、权限（`contents: read`）、超时、步骤全部沿用 U1，不改 `ci.yml` 和 `cross-browser.yml`，不新增密钥。
- 验证命令仍是 `npm run verify`（产品负责人已批准）。
- 直接推送到 `main`，推送后运行 CI；只用个人账号 Shongsu，不用 `gh`；不部署。
- 不新增依赖，`npm ci` 和两步 `audit` 不受影响。
- `eslint.config.js`、`scripts/check-dist.mjs`、`vitest.config.ts` 不改（见 `infrastructure-specification.md`）。

## 2. U7 新增的检查如何进入流水线

| 测试或检查 | 位置 | 在哪一步运行 |
|---|---|---|
| 解析器：公式开头的单元格、`<script>`、不闭合的引号、CRLF/LF/单独 CR 行尾、NUL、超长单元格（`TOO_LONG` 后继续）、第 51 个单元格、1 MB 全空行（断言线性）、第 5,001 行处停止（断言之后不再读取）、开头 BOM 和第二个 BOM | `packages/domain/test/import/` | Vitest 步骤 |
| 检查：五步顺序、R1 至 R10、T1 至 T17 的规格用例（测试名带编号）；重叠索引与两两比较的参考实现对照（固定边界用例：当天往返、相同离开日、返回日等于另一条离开日、完全相同、进行中；200 组 10 天范围随机数据，随机种子固定；打乱顺序再比）；5,000 行同一人少于 1 秒 | `packages/domain/test/import/` | Vitest 步骤 |
| 日历计算：`normalizeDays` 第四个参数、`summarizeDays`（T10 的 1,817 和 1,821）、`clipPlannedToFuture`（T16）；不传第四个参数时 U4 总览的结果不变；U1 至 U5 黄金测试照常运行且不改 | `packages/domain/test/engine/` | Vitest 步骤 |
| 存储：`importTrips` 成功写入、批次标记格式和碰撞重试（注入固定 id）、`STALE`（预览后归档一个人、新建一条重叠出行）、第 3 组时注入失败后两张表逐项不变且没有通知、只新增不改已有记录、表名集合仍为 13 张；`loadPlanContext` 1 次、每表 `bulkAdd` 1 次、`add` 和 `put` 0 次；5,000 组同一人已有 1,000 次出行少于 5 秒（NFR6.24 的 CI 基准；nfr-design 第 3 节说的"不断言耗时"以这一条为准改为断言 5 秒上限）；`writeTripInTx` 重构后 U3、U5 的存储测试不改并全部通过 | `packages/persistence/test/` | Vitest 步骤 |
| 文案：`import.*`、`calendar.*` 中英键一致、整句插值、英文 `_one` / `_other`、词语检查（中文不含"合格"，英文不含 `eligible`、`qualified`）；模板固定英文列名、前三个字节 `EF BB BF` | `packages/i18n/test/`、`packages/domain/test/import/` | Vitest 步骤 |
| 组件：导入对话框（选文件前、过大、编码错误、预览四块各前 50 行和"显示全部"、首屏行元素不超过 200、检查中途关闭、检查中途换文件、`STALE`、存储失败、焦点进出、`aria-live` 文字只在 0%、25%、50%、75%、完成时变化）；日历（只请求当前月、方向键和 PageUp/PageDown、每格名称、无身份标记、按 `DataChanged` kind 重读、`CALENDAR_FAILED`）；失败路径的日志只有错误代码 | `apps/web/src/features/import/`、`features/calendar/` | Vitest 步骤 |
| 端到端：下载模板、导入一个包含有效行和错误行的文件、看到预览和结果、出行列表和总览更新、日历显示导入的出行和计划（PRD T-14）；断网下导入和看日历；axe 扫描导入对话框和日历；360 px 和 1280 px 下无横向滚动、触摸目标不小于 44 px；网络请求记录无跨源请求 | `apps/web/e2e/import-calendar.spec.ts`，测试用 CSV 放在 `apps/web/e2e/fixtures/`（只含虚构人物） | Playwright 步骤（两个 Chromium 视口）；每周工作流跑三种浏览器 |

新测试文件放在上述目录中，Vitest 和 Playwright 会自动发现。覆盖率门槛沿用：全局 80%，`packages/domain/src/**` 95%。耗时上限的断言在覆盖率插桩下放宽（Node 纯检查 3 秒、fake-indexeddb 写入 5 秒不变），只作为复杂度退化的粗检查；浏览器里的精确数值由 U8 实测。

## 3. 性能数值

NFR6.23 至 NFR6.26 的浏览器数值不在每次推送的 CI 里测。CI 检查结构和粗上限：Node 和 fake-indexeddb 的耗时上限、调用次数、首屏行元素数、只请求当前月。精确数值由 U8 用 `apps/web/perf/` 的脚本实测（Chromium，4 倍 CPU 降速）：预览 2 秒、导入事务 3 秒、换月 200 ms、展开 500 ms，追加到 `unit-of-work.md` 的 U8 实测清单。汇总段 `finish()` 的长任务也在 U8 观测，超过 50 ms 时再拆成按人分段。

## 4. 发布和回滚

- U7 不改数据格式（数据库版本仍为 3），所以代码可以直接用 `git revert` 回滚，不需要数据迁移，也不需要 U5 那样的"向前修复"版本。
- 回滚后，已经导入的出行仍在数据库里，是普通出行，旧代码照常显示和编辑；参与记录的 `source` 字段旧代码只读不写，不受影响。
- 导入前没有恢复点（交给 U6）。给家人使用前，在本地用一份虚构的多人 CSV 手动走一遍：下载模板、填写、导入、看预览、确认、在出行列表和日历里核对、逐条删除一条导入的出行。
- 推送前在本地运行一次 `npm run verify`。

## Sources

- U1 至 U5 的 `cicd-pipeline.md`
- `inception/practices-discovery/team-practices.md`
- `construction/u7-import-calendar/nfr-design/performance-design.md`、`security-design.md`、`logical-components.md`
- `construction/u7-import-calendar/nfr-requirements/performance-requirements.md`

## Assumptions & Open Questions

None.
