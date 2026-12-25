import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { cspPlugin } from './csp-plugin.ts';

// 应用版本取自根 package.json 的 version，构建时注入（US8.2）。
const rootPackage = JSON.parse(
  readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
) as { version: string };

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(rootPackage.version),
  },
  plugins: [
    react(),
    VitePWA({
      // 新版本下载后处于等待状态，所有页面关闭后下次打开才生效；不显示更新提示
      // （代码生成计划"审阅留下的做法"，NFR 设计审阅 R-01）。
      registerType: 'prompt',
      // 用独立的注册脚本文件，不用内联脚本（security-design 1）。
      injectRegister: 'script',
      manifest: {
        name: 'Resiva',
        short_name: 'Resiva',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        theme_color: '#0f766e',
        background_color: '#ffffff',
        icons: [
          { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // 预缓存全部构建出的文件，不设 runtimeCaching（infrastructure-specification）。
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,ico,webmanifest}'],
        navigateFallback: '/index.html',
      },
    }),
    // 放在最后：CSP 标签在其他插件注入之后插到 <head> 第一个位置。
    cspPlugin(),
  ],
  build: {
    // 支持的浏览器：Chrome、Edge、Firefox、Safari（Mac、iPhone、iPad）、Android 版 Chrome，
    // 各自最新两个大版本（tech-stack-decisions"浏览器支持"，NFR9.1）。这里取更早的版本作下限，
    // 保证最新两个大版本都在范围内。
    target: ['es2022', 'chrome111', 'edge111', 'firefox114', 'safari16.4'],
    assetsInlineLimit: 0,
    // 不发布源码映射；构建清单供 check:dist 计算首屏体积（NFR9.8）。
    sourcemap: false,
    manifest: true,
  },
  // 规划 Worker 以模块格式打包，文件名带哈希并进入预缓存（infrastructure-specification）。
  worker: {
    format: 'es',
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
