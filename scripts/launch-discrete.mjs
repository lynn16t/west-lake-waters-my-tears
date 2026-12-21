// Windows preview. Keep the user's regular browser and Windows GPU preferences intact.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const { ProgramFiles, 'ProgramFiles(x86)': x86, LOCALAPPDATA, SystemRoot } = process.env;
const browser = ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
  .flatMap(exe => [ProgramFiles, x86, LOCALAPPDATA].filter(Boolean).map(dir => join(dir, exe)))
  .find(existsSync);
if (!browser) throw Error('请先安装 Chrome 或 Edge。');

// The adapter LUID can change at each boot. Read it as two integers to keep all 64 bits.
const query = String.raw`
  $gpu = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\DirectX\*' -ErrorAction SilentlyContinue |
    Where-Object { $_.VendorId -eq 0x10DE -and $_.AdapterLuid } |
    Sort-Object LastSeen,DedicatedVideoMemory -Descending | Select-Object -First 1
  if ($gpu) {
    $bytes = [BitConverter]::GetBytes([long]$gpu.AdapterLuid)
    '{0},{1}' -f [BitConverter]::ToInt32($bytes,4),[BitConverter]::ToUInt32($bytes,0)
  }
`;
const luid = execFileSync(join(SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
  ['-NoProfile', '-NonInteractive', '-Command', query], { encoding: 'utf8', windowsHide: true }).trim();
if (!/^-?\d+,\d+$/.test(luid)) console.warn('未找到 NVIDIA 适配器，将请求浏览器使用高性能显卡。');

// Only this preview reports the actual WebGL device. Leave the scene and build untouched.
const report = `
  const timer = setInterval(() => {
    const scene = window.__westLakeScene;
    if (!scene?.world) return;
    const gl = scene.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '未知显卡';
    document.title = '西湖留影 ｜ ' + gpu.replace(/^ANGLE[(][^,]+, /, '').split(' (0x')[0];
    clearInterval(timer);
  }, 1000);
`;
const server = await createServer({
  root, cacheDir: 'node_modules/.vite-discrete',
  server: { host: '127.0.0.1', port: 5186 },
  plugins: [{ name: 'westlake-gpu-title', transformIndexHtml: () => [
    { tag: 'script', children: report, injectTo: 'body' },
  ] }],
});
await server.listen();
const url = server.resolvedUrls.local[0] + '?perf=1';
console.log('西湖留影', url, '  关闭此终端可停止预览。');
const chrome = spawn(browser, [
  '--user-data-dir=' + join(LOCALAPPDATA, 'WestLakePreview', 'Browser'),
  '--no-first-run', '--no-default-browser-check', '--use-angle=d3d11', '--force_high_performance_gpu',
  ...(/^-?\d+,\d+$/.test(luid) ? ['--use-adapter-luid=' + luid] : []),
  '--window-size=1440,900', '--app=' + url,
], { detached: true, stdio: 'ignore' });
chrome.unref();
