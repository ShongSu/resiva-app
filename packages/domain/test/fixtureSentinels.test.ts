import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// 脚本目录里的 .mjs 没有类型声明；这里只读取名字列表。
// @ts-expect-error 无类型声明的 .mjs
import { FIXTURE_SENTINELS } from '../../../scripts/lib/fixtureSentinels.mjs';

const FIXTURE_SRC = join(__dirname, '..', '..', 'test-fixtures', 'src');
const fixtureText = readdirSync(FIXTURE_SRC)
  .filter((file) => file.endsWith('.ts'))
  .map((file) => readFileSync(join(FIXTURE_SRC, file), 'utf8'))
  .join('\n');

describe('fixture sentinel names (U8 check:dist)', () => {
  it('lists at least one name', () => {
    expect((FIXTURE_SENTINELS as string[]).length).toBeGreaterThan(0);
  });

  it.each(FIXTURE_SENTINELS as string[])('appears in the fixtures: %s', (name) => {
    expect(fixtureText).toContain(name);
  });
});
