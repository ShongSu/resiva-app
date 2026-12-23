import { describe, expect, it } from 'vitest';
import * as domain from '../src/index';

// Step 2 冒烟测试：确认 unit-test-instructions.md 中的测试命令可以运行。
describe('test runner smoke test', () => {
  it('loads the domain package entry', () => {
    expect(domain).toBeTypeOf('object');
  });
});
