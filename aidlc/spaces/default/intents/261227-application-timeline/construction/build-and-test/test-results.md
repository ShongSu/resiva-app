# 测试结果：申请进度卡片和时间线

运行日期：2026-12-28。全部在仓库根目录、本机 macOS 上运行。

## 构建
| 命令 | 退出码 | 结果 |
|---|---|---|
| `npm run build` | 0 | 成功；2,621 个模块；PWA 预缓存 34 项 |
| `npm run check:dist` | 0 | CSP 在 `<head>` 第一位；29 个预缓存文件都不跨域；首屏 JS 256,157 字节（gzip），上限 307,200 |
| `npm run audit:check` | 0 | 生产依赖没有 high 或 critical 漏洞 |
| `npm run licenses:check` | 0 | 43 个生产依赖，许可证都允许 |

## `npm run verify`
| 步骤 | 结果 |
|---|---|
| `format:check`、`lint`、`typecheck` | 通过 |
| `test:coverage` | **失败**：114 个测试文件里 1 个失败，1800 个测试里 2 个失败、1798 个通过 |
| 后面的步骤 | 因为上一步失败没有运行，已单独补跑（见上表和下文） |

## 单元和集成测试（Node + jsdom + fake-indexeddb）
- 命令：`npx vitest run --coverage --coverage.reportOnFailure`，退出码 1（只因为下面 2 个失败；没有覆盖率门槛错误）。
- 合计：1800 个，通过 1798，失败 2，跳过 0。
- 代码生成阶段的第 2–6 条命令包含在这次全量运行里，没有重复运行。

### 失败详情
| 测试 | 断言 | 位置 |
|---|---|---|
| `scripts/test/perfJudge.test.ts` › judgeOverhead › passes within 1.2 times and 150 ms extra | `expect(judgeOverhead(1200, 1000)).toBe('pass')`，实际 `'fail'` | 第 41 行 |
| `scripts/test/perfJudge.test.ts` › judgeOverhead › fails over 1.2 times or over 150 ms extra | `expect(judgeOverhead(1160, 1000)).toBe('pass')`，实际 `'fail'` | 第 47 行 |

原因：`apps/web/perf/judge.ts` 的 `judgeOverhead` 按要求实现，必须同时满足"不超过 1.2 倍"和"多出不超过 150 ms"。测试里 1200 对 1000 多出 200 ms，1160 对 1000 多出 160 ms，都应该判为不通过，测试却期望通过。错的是测试的期望值，判定代码没有错。

### 覆盖率
| 范围 | 行 | 分支 | 函数 | 语句 |
|---|---|---|---|---|
| 全部文件 | 96.23% | 87.16% | 94.71% | 94.5% |

门槛：全仓库行 ≥ 80%，`packages/domain/src/**` 行 ≥ 95%。运行中没有报门槛错误，两项都达到。

## 端到端（真实浏览器，Playwright）
| 命令 | 结果 |
|---|---|
| `npm run test:e2e -- --project=chromium-mobile --project=chromium-desktop` | 94 个全部通过（6.0 分钟），包括新的 `applications.spec.ts` 4 个场景和无障碍检查 |
| 代码生成阶段：webkit-mobile | 通过（本阶段没有重跑） |
| 代码生成阶段：firefox-desktop | 15 个失败，已有问题（引导第 3 步 `navigator.storage.persist()` 不返回），产品负责人已接受；本阶段没有重跑 |

## 性能（真实 Chromium，4 倍降速，各 5 次取中位数）
命令：`npm run perf -- --only NFR8.1,NFR8.2 --skip-build`，5 个测试全部通过（含 3 个自检）。
| 编号 | 数值 | 样本 | 判定 |
|---|---|---|---|
| NFR8.1 无申请 | 758 ms | 758、755、768、713、796 | 基线 |
| NFR8.1 有申请 | 768 ms | 711、768、776、746、800 | 达到：慢 1.2%，多 9 ms |
| NFR8.2 | 139 ms | 476、150、139、129、135 | 达到（少于 1 秒） |

## Target Verification Matrix
与 `build-and-test-summary.md` 的矩阵相同，结论如下：
| Target ID | Verdict |
|---|---|
| TC-COV-ALL、TC-COV-DOMAIN、TC-REGRESSION、TC-LINT、TC-DIST | Met |
| TC-SUITE | Not Met（`perfJudge.test.ts` 2 个失败） |
| TC-CI | N/A（the plan runs no CI Pipeline） |
| NFR1.1、NFR1.2、NFR2.1–NFR2.6、NFR3.1–NFR3.3 | Met |
| NFR4.1–NFR4.4、NFR4.6、NFR4.8 | Met |
| NFR4.5 | Not Met（备份检查没有执行结束状态与结束日期一致、"其他"必须有名称、预设不重复这几条规则） |
| NFR4.7 | Not Met（备注和"其他"名称被 i18n 转义，特殊字符显示为实体） |
| NFR5、NFR6、NFR7、NFR8.1–NFR8.4 | Met |

## 失败处理
1. **本阶段内修复：** 不适用。三个问题都在代码生成写出的源码或测试里，不在本阶段的构建或测试配置里。
2. **分类和影响估计：** 根因阶段是代码生成。
   - `scripts/test/perfJudge.test.ts`：改正 3 个期望值。工作量约 5 分钟，无费用，风险很低。
   - NFR4.7（审阅 R-01）：在申请相关的 `t()` 调用上加 `interpolation: { escapeValue: false }`，与项目里 `ImportPreview.tsx`、`RestoreDialog.tsx` 现有的做法一样（React 文本节点本身已经转义，不会带来注入），再补两条含 `&`、`'`、`<` 的组件测试。工作量约 30 分钟，无费用，风险低。
   - NFR4.5（审阅 R-02）：在 `applicationRows.ts` 加一条不依赖今天日期的检查（结束状态与结束日期一致、"其他"必须有名称、预设不重复），出问题报 `INVALID`，每条补一个 `backup-check` 测试。工作量约 30–45 分钟，无费用，风险低。
3. **自动回到代码生成：** 不适用，因为构建阶段没有设为自动模式。
4. **暂停并询问产品负责人：** 已询问（2026-12-28）。产品负责人选择 **Accept failure**：上面三项（TC-SUITE、NFR4.5、NFR4.7）按已接受的失败记录，不回到代码生成，进入本阶段审批。没有使用回环次数（0/3）。

## Loop-Back Log
