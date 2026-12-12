/** 常见二进制文档扩展名：这类产物没有可读的 diff，只能打开查看 */
const BINARY_EXTENSIONS = new Set([
  'xlsx', 'xls', 'xlsm', 'xlsb', 'csv',
  'docx', 'doc', 'pptx', 'ppt', 'pdf',
  'zip', 'gz', 'tar', '7z',
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico',
  'mp4', 'mov', 'avi', 'mp3', 'wav', 'm4a',
  'sqlite', 'db', 'parquet'
])

export function isBinaryArtifact(path: string): boolean {
  const ext = path.split('.').pop()?.toLowerCase() ?? ''
  return BINARY_EXTENSIONS.has(ext)
}
