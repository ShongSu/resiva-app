import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadBlob } from './download';

/**
 * 下载工具（NFR 设计：Blob 加锚点，立即 revokeObjectURL，不发网络请求）。
 * `createObjectURL`、`revokeObjectURL` 用 `vi.fn()` 替身（unit-test-instructions "模拟和替身"）。
 */
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubUrl() {
  const createObjectURL = vi.fn((_blob: Blob) => 'blob:resiva-download-test');
  const revokeObjectURL = vi.fn();
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
  return { createObjectURL, revokeObjectURL };
}

describe('downloadBlob', () => {
  it('hands the blob to the browser through one temporary link, then removes the link and revokes the address', () => {
    const { createObjectURL, revokeObjectURL } = stubUrl();
    const seen: Array<{ download: string; href: string; attached: boolean }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      seen.push({
        download: this.download,
        href: this.href,
        attached: document.body.contains(this),
      });
    });
    const blob = new Blob(['hello'], { type: 'text/plain' });
    downloadBlob(blob, 'hello.txt');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(seen).toEqual([
      { download: 'hello.txt', href: 'blob:resiva-download-test', attached: true },
    ]);
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:resiva-download-test');
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('makes no network request', () => {
    stubUrl();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    downloadBlob(new Blob(['x']), 'x.txt');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('still revokes the address when the click throws, and lets the error reach the caller', () => {
    const { revokeObjectURL } = stubUrl();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => downloadBlob(new Blob(['x']), 'x.txt')).toThrow('blocked');
    expect(revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:resiva-download-test');
    // 出错时临时链接也不留在页面上。
    expect(document.querySelector('a[download]')).toBeNull();
  });

  it('lets the error from createObjectURL reach the caller without revoking anything', () => {
    const { createObjectURL, revokeObjectURL } = stubUrl();
    createObjectURL.mockImplementation(() => {
      throw new Error('unsupported');
    });
    expect(() => downloadBlob(new Blob(['x']), 'x.txt')).toThrow('unsupported');
    expect(revokeObjectURL).not.toHaveBeenCalled();
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
