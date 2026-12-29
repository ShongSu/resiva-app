import { APPLICATION_PRESETS, type Application } from '@resiva/domain';

/**
 * 申请行的内容检查（备份检查和导出共用）：预设标识必须属于这个申请的类型。
 * 未来日期、进行中唯一和结束日期顺序在保存时检查，这里不检查：
 * 恢复的是当时已通过保存校验的数据，导入时不依赖设备时钟。
 */
export function applicationPresetsValid(app: Pick<Application, 'kind' | 'steps'>): boolean {
  const allowed: ReadonlyArray<string> = APPLICATION_PRESETS[app.kind];
  return app.steps.every(
    (step) => step.presetKey === undefined || allowed.includes(step.presetKey),
  );
}
