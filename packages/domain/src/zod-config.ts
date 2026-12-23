import { z } from 'zod';

// zod 的无 eval 模式：不用 new Function 生成校验代码，避免触发生产 CSP（security-design 1）。
// 由 packages/domain 入口第一个导入，整个应用只设置一次。
z.config({ jitless: true });
