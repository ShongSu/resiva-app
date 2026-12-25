/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 打印样式（performance-design 第 6 节，R11，AC6.2.2、AC6.3.1）。jsdom 不排版，所以这里检查样式文件里
 * 那几条让"每页都有免责声明和未完成"成立的规则还在；真正每页重复的效果由端到端测试和 U8 的人工打印走查确认。
 */
const css = readFileSync(
  join(process.cwd(), 'apps', 'web', 'src', 'features', 'reports', 'print.css'),
  'utf8',
);

/** 去掉注释，只看规则本身。 */
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');

function printBlock(): string {
  const start = rules.indexOf('@media print');
  expect(start).toBeGreaterThanOrEqual(0);
  return rules.slice(start);
}

describe('report print styles', () => {
  it('repeats the layout table head and foot on every printed page, in the document flow', () => {
    const print = printBlock();
    expect(print).toMatch(
      /body\.reports-page-active \.report-layout > thead\s*\{[^}]*display:\s*table-header-group/,
    );
    expect(print).toMatch(
      /body\.reports-page-active \.report-layout > tfoot\s*\{[^}]*display:\s*table-footer-group/,
    );
    expect(print).not.toMatch(/position:\s*fixed/);
  });

  it('hides the head and foot on screen, where the start and end disclaimers are read instead', () => {
    const screenBlock = rules.slice(rules.indexOf('@media screen'), rules.indexOf('@media print'));
    expect(screenBlock).toMatch(/\.report-layout > thead/);
    expect(screenBlock).toMatch(/\.report-layout > tfoot/);
    expect(screenBlock).toMatch(/display:\s*none/);
  });

  it('hides the two body disclaimers when printing, because the head and foot already carry them', () => {
    expect(printBlock()).toMatch(/\.report-body-disclaimer\s*\{[^}]*display:\s*none/);
  });

  it('hides the navigation, the skip link and the choices when printing, only on the reports page', () => {
    const print = printBlock();
    expect(print).toMatch(/body\.reports-page-active nav/);
    expect(print).toMatch(/body\.reports-page-active \[data-testid='skip-link'\]/);
    expect(print).toMatch(/body\.reports-page-active \.report-screen-only/);
    expect(print).toMatch(/display:\s*none\s*!important/);
  });

  it('keeps trip table rows whole, but not the layout table row, and prints in light colours', () => {
    expect(printBlock()).toMatch(
      /body\.reports-page-active \.report-sheet table:not\(\.report-layout\) tr\s*\{[^}]*break-inside:\s*avoid/,
    );
    expect(printBlock()).toMatch(/background:\s*#fff/);
  });

  it('does not leak to other pages: no @page rule, and every print selector starts with the page class', () => {
    expect(rules).not.toMatch(/@page/);
    const print = printBlock();
    const body = print.slice(print.indexOf('{') + 1);
    const selectors = [...body.matchAll(/(?:^|\})\s*([^{}]+)\{/g)].map((m) => m[1] ?? '');
    expect(selectors.length).toBeGreaterThan(0);
    for (const group of selectors) {
      for (const selector of group.split(',')) {
        expect(selector.trim()).toMatch(/^body\.reports-page-active\b/);
      }
    }
  });

  it('loads nothing from outside: no imports, no remote addresses, no fonts or images', () => {
    expect(css).not.toMatch(/@import/);
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/https?:\/\//);
    expect(css).not.toMatch(/@font-face/);
  });
});
