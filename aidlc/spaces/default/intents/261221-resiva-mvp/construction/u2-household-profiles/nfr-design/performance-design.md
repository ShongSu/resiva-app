# U2 u2-household-profiles — 性能设计（Performance Design）

依据：`construction/u2-household-profiles/nfr-requirements/performance-requirements.md`（NFR5.2、NFR6.6 至 NFR6.8、NFR7.2）、`tech-stack-decisions.md`（NFR4.2、NFR8.2、NFR8.3、NFR10.3、NFR11.2、NFR13.2、NFR14.2）、`construction/u2-household-profiles/functional-design/functional-spec.md`、`inception/contract-design/contract-summary.md`（C3）。

## 1. 查询（NFR6.6、NFR6.7）

- 三张新表 `ruleExceptions`、`exclusionPeriods`、`documents` 都有 `profileId` 索引；人员详情用 `where('profileId').equals(id)` 读取，不扫描全表。
- `previewDeletePerson` 用同样的索引计数（`count()`），出行数通过 `tripParticipations` 的 `profileId` 索引取得这个人参加的出行 id，再按 `tripId` 索引统计每次出行的参与人数。
- 人员详情页一次调用 `getPersonSnapshot(id)` 读取全部分组的数据，不为每个分组单独查询。

## 2. 重叠检查（NFR7.2）

- 身份区间、例外、排除期的重叠检查是 `packages/domain` 中的纯函数：先按开始日期排序，再比较相邻区间，复杂度 O(n log n)；编辑时排除自身。
- 测试覆盖 50 段区间的正确性。

## 3. 通知和缓存（NFR6.8）

- 每个写方法在事务成功后只发一条 `DataChanged`，`profileIds` 只含被改的人（删除时还含同一出行的其他参与人）。
- U1 的计算缓存按人员失效，`kind` 为 `special`、`document` 时 U2 不影响 PR 结果，但仍让缓存失效，为 U4 做准备。

## 4. 数据格式升级（NFR8.3）

- 在 U1 的 `migrations` 中加版本 2：`ruleExceptions: 'id, profileId'`、`exclusionPeriods: 'id, profileId'`、`documents: 'id, profileId'`，不写 `upgrade` 函数（不改已有数据）。
- 升级时如果另一个标签页还开着旧版本：旧页面收到 `versionchange` 后关闭连接并显示"应用已在另一个窗口更新，请刷新页面"（U1 已有的处理）；新页面在升级被阻塞期间显示"正在等待其他窗口关闭"，旧页面关闭后自动继续。
- 测试：用版本 1 建库并写入数据，再用版本 2 打开，检查已有数据全部保留、三张新表存在（functional-spec T22）。

## 5. 事务（NFR8.2）

- 所有 U2 写方法各用一个 Dexie `rw` 事务；任何一步抛错，Dexie 自动回滚，方法把错误包装成 `StorageFailure` 抛出，不重试。
- 删除事务的回滚测试：在删除 tripParticipations 后人为抛错，检查八张表的数据都不变、没有发通知（functional-spec T14）。

## 6. 界面（NFR5.2、NFR4.2）

- 六个分组用原生 `details`/`summary`，键盘可展开折叠，屏幕阅读器读出展开状态。
- 360 px 宽度下，每行的类别、起止日期和操作按钮分两行排列，不截断；按钮最小 44×44 px。
- Playwright 在 360 px 和 1280 px 下打开人员详情和删除确认框，并做 axe 扫描；另在组件测试中用纯键盘完成"添加身份区间"和"取消删除"，断言焦点顺序和 `aria-expanded` 状态。

## 7. 文案（NFR11.2，审阅 R-02）

- 带变量的句子都用 i18next 的整句插值，不拼接片段，例如 `"status.overlap": "与 {{period}} 重叠"`。
- 带数量的句子用 i18next 的复数形式（英文 `_one` / `_other`），例如 `"delete.statusPeriods_one": "1 status period"`、`"delete.statusPeriods_other": "{{count}} status periods"`；中文只有一种形式。
- 测试：两套文案的键一致（U1 已有）；另加一个测试，检查 en-CA 中所有带 `count` 的键都同时有 `_one` 和 `_other`。

## 8. 其他

| ID | 设计 |
|---|---|
| NFR10.3 | 重叠检查、归档检查、空档计算放在 `packages/domain`；Dexie 操作只在 `packages/persistence`；边界 lint 规则不变 |
| NFR13.2 | 仓储构造函数接收 `today: () => IsoDate`，`apps/web` 传入 U1 的 `today()`；测试传入固定日期 |
| NFR14.2 | V1 至 V10 和 T1 至 T22 都有测试；全项目行覆盖率门槛 80% 不变 |

## Sources

- `construction/u2-household-profiles/nfr-requirements/performance-requirements.md`、`tech-stack-decisions.md` 和 review-01.md
- `construction/u2-household-profiles/functional-design/functional-spec.md`
- `inception/contract-design/contract-summary.md`

## Assumptions & Open Questions

None.
