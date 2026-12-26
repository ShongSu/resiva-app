/**
 * 回滚核对记录 `docs/release/rollback-check.md` 的生成（NFR8.22，security-design 13）。
 * 只有纯函数：脚本把各浏览器的结果传进来，这里排出 Markdown。记录里只写相对路径、
 * 提交号和角色，不写姓名、邮箱和个人路径（`release-docs.test.ts` 会扫描）。
 */

/** 浏览器名到记录里的写法。 */
const BROWSER_LABEL = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit' };

/** fake-indexeddb 上的结论（U5 回滚说明、U6 回滚说明），与真实浏览器对照用。 */
export const FAKE_INDEXEDDB_EXPECTATIONS = [
  {
    step: 1,
    source: 'U6 code-summary 回滚',
    text: '用版本 3 的定义打开已升级到版本 4 的库，能打开；13 张表照常读写；两张恢复点表的数据还在，旧代码不认识它们；再用版本 4 打开，恢复点完好。',
  },
  {
    step: 2,
    source: 'security-design 13',
    text: '版本 4 的升级抛错后，库保持在版本 3，数据不变；再用版本 3 打开，数据与之前相同。（fake-indexeddb 上没有做过这一步，这里是第一次实测。）',
  },
  {
    step: 3,
    source: 'U5 code-summary 回滚说明',
    text: '版本 3 的库用只声明到版本 2 的代码打开，能打开，没有存储错误页；三张计划表保留；旧代码删除人员不清理计划表，留下孤立的计划参与记录；再用新代码打开，计划标签显示“有 N 条计划无法读取”。',
  },
];

/**
 * @param {string} name
 * @returns {string}
 */
function browserLabel(name) {
  return /** @type {Record<string, string>} */ (BROWSER_LABEL)[name] ?? name;
}

/**
 * @param {string} text
 * @returns {string} 表格单元格里安全的文字
 */
function cell(text) {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

/**
 * @typedef {{ label: string, ok: boolean, detail: string }} CheckRecord
 * @typedef {{ id: number, title: string, status: 'pass' | 'fail', checks: CheckRecord[], error?: string }} StepRecord
 * @typedef {{ name: string, ran: boolean, reason?: string, userAgent?: string, steps?: StepRecord[], seconds?: number, exitCode?: number }} BrowserRecord
 * @typedef {{ label: string, dataVersion: number, commit: string, note: string }} BuildRecord
 * @typedef {{
 *   date: string,
 *   builds: BuildRecord[],
 *   dirtyPaths: string[],
 *   browsers: BrowserRecord[],
 *   totalSeconds: number,
 *   worktreesRemoved: boolean,
 * }} RollbackData
 */

/**
 * 步骤的整体结论：每个运行过的浏览器都通过时为“通过”。
 *
 * @param {BrowserRecord[]} browsers
 * @param {number} id
 * @returns {{ ran: number, passed: number }}
 */
export function stepSummary(browsers, id) {
  let ran = 0;
  let passed = 0;
  for (const browser of browsers) {
    if (!browser.ran) continue;
    const step = browser.steps?.find((item) => item.id === id);
    ran += 1;
    if (step?.status === 'pass') passed += 1;
  }
  return { ran, passed };
}

/**
 * @param {RollbackData} data
 * @returns {string} Markdown
 */
export function renderRecord(data) {
  const ranBrowsers = data.browsers.filter((browser) => browser.ran);
  const skipped = data.browsers.filter((browser) => !browser.ran);
  const lines = [];
  lines.push('# 真实浏览器回滚核对记录', '');
  lines.push(
    `运行日期：${data.date}。由 \`npm run rollback-check\` 生成（NFR8.22，security-design 第 13 节）。`,
    '',
  );

  lines.push('## 方法', '');
  lines.push(
    '- 用 `git worktree` 把旧提交检出到 `.tmp/rollback-builds/`，各自用自己的锁文件 `npm ci`、`npm run build`；当前构建来自仓库工作区。',
    '- 三份构建依次在同一端口（4173）上用 `vite preview` 预览：停一个、起一个，所以源相同，IndexedDB 在三份构建之间共用。',
    "- 每种浏览器用 `launchPersistentContext(.tmp/rollback/<浏览器>/<步骤>, { serviceWorkers: 'block' })`；用户数据目录在一个步骤里不关闭，数据在换构建之间保留。",
    '- 每次换构建后先比较页面里 `script[type="module"]` 的 `src` 与该构建 `dist/index.html` 的入口文件名（带内容哈希），不同就停止，不继续后面的断言。',
    '- 升级失败不改生产代码：用 `page.addInitScript` 包装 `IDBDatabase.prototype.createObjectStore`，名称为 `restorePoints` 时抛出错误。',
    "- 核对的是数据格式的回滚，不是 Service Worker 的更新过程。线上回滚时，用户要等新的 Service Worker 生效后才拿到旧构建；U1 的 `registerType: 'prompt'` 行为不变，本核对不覆盖这一点。",
    '- 每次换构建用一个新页面打开首页（不是在旧页面上刷新），旧页面先关掉，这样旧构建的数据库连接不会挡住新构建的升级。',
    '',
  );

  lines.push('## 构建', '');
  lines.push('| 标签 | 数据版本 | 提交 | 说明 |', '|---|---|---|---|');
  for (const build of data.builds) {
    lines.push(
      `| ${build.label} | ${build.dataVersion} | \`${build.commit}\` | ${cell(build.note)} |`,
    );
  }
  lines.push('');
  if (data.dirtyPaths.length > 0) {
    lines.push(
      `本次用 \`--allow-dirty\` 运行：当前构建（版本 4）来自工作区，不是干净的提交。工作区比最后一次提交多出下面这些路径，应用代码（\`apps/web/src\`、\`packages/\`）没有变化：`,
      '',
    );
    for (const path of data.dirtyPaths) lines.push(`- \`${path}\``);
    lines.push('');
  }

  lines.push('## 步骤', '');
  lines.push(
    '1. 新构建（版本 4）上恢复家庭基准备份（3 人，每人 30 次出行，3 条共享计划），建出恢复点；换版本 3 打开：页面正常，人员、计划可读，能写入一个人和一次出行；换回版本 4：数据和恢复点列表完好。',
    '2. 升级失败：先用版本 3 建一个新库（另一个用户数据目录），再让版本 4 的升级失败，断言显示存储错误页；再用版本 3 打开，数据与之前相同。',
    '3. U5：版本 3 的库（含计划 A：Mom 和 Dad 共享，计划 B：只有 Dad）用版本 2 打开，删除有计划的 Dad；换回新构建，看“计划”标签是否显示“有 N 条计划无法读取”。',
    '',
  );

  lines.push('## 结果', '');
  if (ranBrowsers.length === 0) {
    lines.push('没有任何浏览器运行。', '');
  }
  lines.push(
    '| 步骤 | ' + ranBrowsers.map((browser) => browserLabel(browser.name)).join(' | ') + ' |',
  );
  lines.push('|---|' + ranBrowsers.map(() => '---').join('|') + '|');
  for (const id of [1, 2, 3]) {
    const cells = ranBrowsers.map((browser) => {
      const step = browser.steps?.find((item) => item.id === id);
      if (!step) return '未运行';
      return step.status === 'pass' ? '通过' : '**失败**';
    });
    lines.push(`| 步骤 ${id} | ${cells.join(' | ')} |`);
  }
  lines.push('');
  for (const browser of ranBrowsers) {
    lines.push(`### ${browserLabel(browser.name)}`, '');
    if (browser.userAgent) lines.push(`浏览器：\`${browser.userAgent}\``, '');
    lines.push(`用时：${browser.seconds ?? 0} 秒。`, '');
    for (const step of browser.steps ?? []) {
      lines.push(
        `**步骤 ${step.id}：${step.title}**：${step.status === 'pass' ? '通过' : '失败'}`,
        '',
      );
      lines.push('| 核对 | 结果 | 实际观察 |', '|---|---|---|');
      for (const check of step.checks) {
        lines.push(
          `| ${cell(check.label)} | ${check.ok ? '通过' : '失败'} | ${cell(check.detail)} |`,
        );
      }
      if (step.error) lines.push('', `停止原因：${step.error}`);
      lines.push('');
    }
  }

  lines.push('## 没有运行的浏览器', '');
  if (skipped.length === 0) {
    lines.push('三种浏览器都运行了。', '');
  } else {
    for (const browser of skipped) {
      lines.push(`- ${browserLabel(browser.name)}：没有运行。${browser.reason ?? ''}`);
    }
    lines.push(
      '',
      '没有运行的浏览器，其回滚行为没有在真实浏览器里核对过，只有 fake-indexeddb 上的结论；在装好该浏览器的机器上运行 `npm run rollback-check` 可补上，补上前不要把它当作已核对。',
      '',
    );
  }

  lines.push('## 与 fake-indexeddb 结果的对照', '');
  lines.push('| 步骤 | fake-indexeddb 的结论 | 真实浏览器 |', '|---|---|---|');
  for (const expectation of FAKE_INDEXEDDB_EXPECTATIONS) {
    const summary = stepSummary(data.browsers, expectation.step);
    let verdict = '没有运行';
    if (summary.ran > 0) {
      verdict =
        summary.passed === summary.ran
          ? `${summary.passed}/${summary.ran} 个浏览器通过，与结论一致`
          : `${summary.passed}/${summary.ran} 个浏览器通过，**与结论不同**`;
    }
    lines.push(
      `| 步骤 ${expectation.step} | ${cell(expectation.text)}（${expectation.source}） | ${verdict} |`,
    );
  }
  lines.push('');

  if (stepSummary(data.browsers, 3).passed < stepSummary(data.browsers, 3).ran) {
    lines.push('## 步骤 3 与结论不同：影响和处理', '');
    lines.push(
      '- **观察到的**：版本 2 删除 Dad 之后，新构建打开不报错，“计划”标签正常显示，但没有“有 N 条计划无法读取”的提示。共享计划 A 仍然列出，同行人一栏缺少 Dad 的名字。',
      '- **原因**：新构建只把“解析失败”和“所属计划不存在”的参与记录计为无法读取；孤立的参与记录所属的计划还在，所以不计数，也不被过滤。',
      '- **影响**：U5 code-summary 第 4 节写的“重新上线后会显示有 N 条计划无法读取”不成立。共享计划会带着一个没有名字的同行人；只有被删除的人参加的计划不属于任何现有的人，计划标签里看不到它，数据留在库里（按代码推断，本次没有直接观察）。数据没有损坏，应用没有报错。',
      '- **处理办法（待产品负责人决定）**：回滚期间不要删除人员（U5 已有此建议）；已经删除的，共享计划可以在“计划”标签里删除或编辑；只属于被删除的人的计划需要用“重置所有数据”或恢复备份才能清掉。是否要在新构建里补一个“跳过没有对应人员的参与记录并计数”的修复，列为后续工作，U8 不改代码。',
      '',
    );
  }

  const step3 = stepSummary(data.browsers, 3);
  if (step3.ran > 0 && step3.passed === step3.ran) {
    lines.push('## 步骤 3 的修复经过', '');
    lines.push(
      '- **U5 的说法**：U5 code-summary 第 4 节写的是，回滚到版本 2 删除人员后，重新上线会显示“有 N 条计划无法读取”。',
      '- **第一次实测（修复前）**：这个说法不成立。新构建打开不报错，但不提示；共享计划带着一个没有名字的同行人，只属于被删除的人的计划在“计划”标签里看不到，数据留在库里。原因：当时只把“解析失败”和“所属计划不存在”的参与记录计为无法读取，没有对应人员的参与记录既不计数也不过滤。',
      '- **修复（U8 Step 16a）**：计划读取跳过没有对应人员的参与记录并计入“无法读取”；参与记录全部被跳过的计划也计入，不在列表里出现；共享计划保留其他人。没有改数据格式，没有删除任何记录。',
      '- **修复后**：上面的步骤 3 通过。提示里的数字按跳过的记录数计：被删除的人在共享计划里 1 条，在只属于他的每个计划里各 2 条（参与记录 1 条加计划 1 条）。',
      '',
    );
  }

  lines.push('## 清理', '');
  lines.push(
    data.worktreesRemoved
      ? '运行结束后两个旧构建的工作树已删除，`git worktree list` 只剩主工作树。'
      : '**运行结束后工作树没有删干净**，请手动运行 `git worktree list` 检查并用 `git worktree remove --force` 删除。',
    '',
    `总用时：${data.totalSeconds} 秒（含两次旧提交的 \`npm ci\` 和构建）。`,
    '',
  );

  lines.push('## 产品负责人确认', '');
  lines.push('产品负责人看过上面的结果后，在下面写日期并确认（只写日期和角色，不写姓名）。', '');
  lines.push('- 角色：产品负责人', '- 日期：', '- 结论（通过 / 不通过）：', '');
  return lines.join('\n');
}
