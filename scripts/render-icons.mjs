#!/usr/bin/env node
/**
 * 用 Playwright 的 Chromium 把 apps/web/public/icons/icon.svg 渲染成 PNG 安装图标（US8.2、FR20.1）。
 * 生成 icon-192.png、icon-512.png、apple-touch-icon.png（180）和 icon-maskable-512.png。
 * maskable 版本在主题色背景上把图形缩到中间 80%，留出安全区。
 * 只在需要重画图标时运行：node scripts/render-icons.mjs
 */
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ICONS = join(ROOT, 'apps', 'web', 'public', 'icons');
const THEME_COLOR = '#0f766e';

const svg = readFileSync(join(ICONS, 'icon.svg'), 'utf8');
const svgDataUrl = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

/** 整页只放一张图，`scale` 是图在画布里占的比例，其余部分是主题色。 */
/**
 * @param {number} size
 * @param {number} scale
 */
function pageHtml(size, scale) {
  const inner = Math.round(size * scale);
  return `<!doctype html><html><body style="margin:0;background:${THEME_COLOR}">
<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${THEME_COLOR}">
<img src="${svgDataUrl}" width="${inner}" height="${inner}" style="display:block" alt="">
</div></body></html>`;
}

const TARGETS = [
  { file: 'icon-192.png', size: 192, scale: 1 },
  { file: 'icon-512.png', size: 512, scale: 1 },
  { file: 'apple-touch-icon.png', size: 180, scale: 1 },
  { file: 'icon-maskable-512.png', size: 512, scale: 0.8 },
];

const browser = await chromium.launch();
try {
  for (const { file, size, scale } of TARGETS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(pageHtml(size, scale));
    await page.waitForFunction(() => document.images[0]?.complete === true);
    const png = await page.screenshot({
      type: 'png',
      clip: { x: 0, y: 0, width: size, height: size },
    });
    await writeFile(join(ICONS, file), png);
    await page.close();
    process.stdout.write(`wrote ${file} (${size}x${size})\n`);
  }
} finally {
  await browser.close();
}
