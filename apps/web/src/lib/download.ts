/**
 * 下载一个文件：Blob 加锚点的 download 属性，随后立即 revokeObjectURL；不发网络请求。
 * 调用方负责 try/catch（例如浏览器不支持时抛错）。出错时临时锚点也会被移除。
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  try {
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}
