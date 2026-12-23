/** 确定性的、符合 UUID v4 格式的测试 id。 */
export function fixtureId(sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 0) {
    throw new RangeError(`INVALID_FIXTURE_SEQUENCE: ${sequence}`);
  }
  const tail = sequence.toString(16).padStart(12, '0');
  return `00000000-0000-4000-8000-${tail}`;
}
