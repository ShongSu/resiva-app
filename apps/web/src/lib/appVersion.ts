/** 应用版本：构建时由根 package.json 的 version 注入（vite.config.ts 和 vitest.config.ts 的 define）。 */
export const appVersion: string = __APP_VERSION__;

/** 写进备份文件的应用版本，同 `appVersion`。 */
export const APP_VERSION: string = appVersion;
