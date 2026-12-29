# 性能测试说明：申请进度卡片和时间线

依据：`nfr-requirements/performance-requirements.md`（NFR8.1、NFR8.2）、`scalability-requirements.md`（NFR8.3、NFR8.4）。

## 运行
```bash
npm run build
```
```bash
npm run perf -- --only NFR8.1,NFR8.2 --skip-build
```
- 在真实 Chromium 里运行（Playwright，CPU 4 倍降速），每项重复 5 次取中位数。
- 用 `--only` 时脚本按快速模式处理，只写 `.tmp/perf/performance-smoke.md`，允许工作区有未提交的改动。正式模式（写 `docs/release/performance.md`）要求工作区没有未提交的改动，所以要在提交之后运行。

## 判定
| 编号 | 数据 | 测量 | 通过标准 |
|---|---|---|---|
| NFR8.1 | 家庭基准 20 人，"无申请"和"每人 3 个申请、每个 8 步"两份，同一次运行交替测 | 从导航到 40 张结果卡片都出现 | 有申请的中位数不超过无申请的 1.2 倍，且多出不超过 150 ms（需求原文是慢不超过 20%） |
| NFR8.2 | 1 人，50 个申请、每个 40 步（上限，NFR8.3） | 从点人员到"申请"分组里 50 个申请都出现 | 少于 1 秒 |

## 测量范围说明
NFR8.1 计时到结果卡片出现为止。申请卡片在结果卡片之后才读数据，脚本会核对它们都出现了，但不计入时间。所以这一项证明的是申请数据没有拖慢计算结果，没有测申请卡片本身的渲染时间（代码生成审阅 R-04）。
