/**
 * 夹具专用的虚构名字（U8 代码生成计划 Step 4）。
 * 这些名字只出现在 packages/test-fixtures 里，应用代码里不会出现；
 * 出现在构建产物的 JS 里，说明测试数据被打进了发布包。
 * `packages/domain/test/fixtureSentinels.test.ts` 断言每个名字确实在夹具里出现。
 */
export const FIXTURE_SENTINELS = [
  'Test Mom',
  'Test Dad',
  'Test Kid',
  'Test Old Kid',
  'Test holiday',
  'Test summer trip',
  'Test family trip',
];

/** 路径片段：出现在构建产物的 JS 里，说明夹具包被引用。 */
export const FIXTURE_PATH_FRAGMENT = 'test-fixtures';
