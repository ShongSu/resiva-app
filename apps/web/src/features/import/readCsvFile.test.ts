import { afterEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_MAX_FILE_BYTES } from '@resiva/domain';
import { readCsvFile } from './readCsvFile';

/**
 * 读 CSV 文件（security-design 第 1 节，US3.9）：扩展名、大小、严格的 UTF-8 解码。
 * jsdom 的 File 自带 arrayBuffer()，不需要替身；这里的第一条测试保证这一点不会悄悄变化。
 */
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const csv = (parts: BlobPart[], name = 'trips.csv') => new File(parts, name, { type: 'text/csv' });

describe('readCsvFile (US3.9)', () => {
  it('reads bytes through File.arrayBuffer in jsdom and decodes them as UTF-8, Chinese included', async () => {
    const file = csv(['person,notes\n测试我,家人团聚\n']);
    expect(typeof file.arrayBuffer).toBe('function');
    const result = await readCsvFile(file);
    expect(result).toEqual({ ok: true, text: 'person,notes\n测试我,家人团聚\n' });
  });

  it('drops one leading BOM and keeps a second one as text', async () => {
    const one = await readCsvFile(csv(['\uFEFFperson\nA\n']));
    expect(one).toEqual({ ok: true, text: 'person\nA\n' });
    const two = await readCsvFile(csv(['\uFEFF\uFEFFperson\n']));
    expect(two).toEqual({ ok: true, text: '\uFEFFperson\n' });
  });

  it('accepts .csv in any letter case and rejects every other extension without reading it', async () => {
    expect((await readCsvFile(csv(['a'], 'TRIPS.CSV'))).ok).toBe(true);
    for (const name of ['trips.txt', 'trips.xlsx', 'trips', 'trips.csv.exe', 'csv']) {
      const file = csv(['a'], name);
      const spy = vi.spyOn(file, 'arrayBuffer');
      expect(await readCsvFile(file), name).toEqual({ ok: false, reason: 'NOT_CSV' });
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it('accepts a file of exactly 1 MB and refuses one byte more without reading the content', async () => {
    const exact = csv([new Uint8Array(IMPORT_MAX_FILE_BYTES).fill(97)]);
    const accepted = await readCsvFile(exact);
    expect(accepted.ok).toBe(true);
    const over = csv([new Uint8Array(IMPORT_MAX_FILE_BYTES + 1).fill(97)]);
    const spy = vi.spyOn(over, 'arrayBuffer');
    expect(await readCsvFile(over)).toEqual({ ok: false, reason: 'TOO_LARGE' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('reports a bad encoding for invalid UTF-8 bytes and for UTF-16, without logging', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const invalid = csv([new Uint8Array([0x70, 0xff, 0xfe, 0x41])]);
    expect(await readCsvFile(invalid)).toEqual({ ok: false, reason: 'BAD_ENCODING' });
    const utf16 = csv([new Uint8Array([0xff, 0xfe, 0x70, 0x00, 0x65, 0x00])]);
    expect(await readCsvFile(utf16)).toEqual({ ok: false, reason: 'BAD_ENCODING' });
    expect(errors).not.toHaveBeenCalled();
  });

  it('reads an empty file as empty text', async () => {
    expect(await readCsvFile(csv([]))).toEqual({ ok: true, text: '' });
  });

  it('logs only the error code and reports READ_FAILED when the file cannot be read', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const file = csv(['person\nTest Mom\n']);
    vi.spyOn(file, 'arrayBuffer').mockRejectedValue(new Error('secret Test Mom 2026-05-10'));
    expect(await readCsvFile(file)).toEqual({ ok: false, reason: 'READ_FAILED' });
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR IMPORT_READ_FAILED']]);
  });

  it('logs the code and reports READ_FAILED when decoding fails for a reason other than bad bytes', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubGlobal(
      'TextDecoder',
      class {
        decode(): string {
          throw new RangeError('unexpected');
        }
      },
    );
    expect(await readCsvFile(csv(['a']))).toEqual({ ok: false, reason: 'READ_FAILED' });
    expect(errors.mock.calls).toEqual([['RESIVA_ERROR IMPORT_READ_FAILED']]);
  });
});
