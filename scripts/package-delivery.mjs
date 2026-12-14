import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT = path.join('delivery', '课程实验五-一湖春水');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EXCLUDED_DIRS = new Set([
  '.git', 'node_modules', 'dist', '.qa', 'delivery', 'shots', '.vite', '__pycache__',
]);
const REQUIRED_SCREENSHOTS = [
  '01-map-basic-full.png',
  '02-map-basic-local.png',
  '03-graphical-query-depth.png',
  '04-thematic-W1-before.png',
  '05-thematic-W3-after.png',
  '06-attr-query-su-6bridges.png',
  '07-attr-query-yadi-single.png',
  '08-attr-query-empty.png',
  '09-compare-3d-W1-before.png',
  '10-compare-3d-W3-after.png',
  '11-compare-3d-W4-modern.png',
  '12-folk-interview-card.png',
];
const REQUIRED_DOCS = [
  'docs/课程验收素材/实验五-实验报告初稿.md',
  'docs/课程验收素材/实验五-语音录屏解说稿.md',
  'docs/课程验收素材/启动与交付说明.md',
  'docs/西湖同游策划/README.md',
];
const REQUIRED_ASSETS = [
  'public/assets/west-lake-glo30.bin',
  'public/assets/west-lake-elevation.bin',
  'package.json',
  'package-lock.json',
  'index.html',
];

function parseArgs(argv) {
  let check = false;
  let outArg = DEFAULT_OUT;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') {
      check = true;
    } else if (arg === '--out') {
      const next = argv[i + 1];
      if (!next) throw new Error('Missing path after --out');
      outArg = next;
      i++;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  const outDir = path.resolve(ROOT, outArg);
  const rel = path.relative(ROOT, outDir);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`--out must resolve inside project root: ${outArg}`);
  }
  return { check, outDir };
}

function isExcludedName(name) {
  return EXCLUDED_DIRS.has(name)
    || name.startsWith('~$')
    || name.endsWith('.log')
    || name.endsWith('.tmp');
}

function collectFiles(dir, relBase = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  const files = [];
  for (const entry of entries) {
    if (isExcludedName(entry.name)) continue;
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectFiles(full, rel));
    else if (entry.isFile()) files.push({ full, rel });
  }
  return files;
}

function sha256(filePath) {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function validateDelivery(outDir) {
  for (const rel of REQUIRED_ASSETS) {
    const target = path.join(outDir, rel);
    if (!fs.existsSync(target)) throw new Error(`Missing required file in delivery: ${rel}`);
  }
  for (const shot of REQUIRED_SCREENSHOTS) {
    const rel = `docs/课程验收素材/screenshots/${shot}`;
    const target = path.join(outDir, rel);
    if (!fs.existsSync(target)) throw new Error(`Missing screenshot: ${rel}`);
    const fd = fs.openSync(target, 'r');
    try {
      const head = Buffer.alloc(8);
      const read = fs.readSync(fd, head, 0, 8, 0);
      if (read < 8 || !head.equals(PNG_MAGIC)) {
        throw new Error(`Invalid PNG signature: ${rel}`);
      }
    } finally {
      fs.closeSync(fd);
    }
  }
  const linkPattern = /!?\[[^\]]*\]\(([^)]+)\)/g;
  for (const docRel of REQUIRED_DOCS) {
    const docPath = path.join(outDir, docRel);
    if (!fs.existsSync(docPath)) throw new Error(`Missing document: ${docRel}`);
    const content = fs.readFileSync(docPath, 'utf8');
    for (const match of content.matchAll(linkPattern)) {
      const rawTarget = match[1].trim().split(/\s+/)[0].replace(/^<|>$/g, '');
      if (!rawTarget || /^(https?:|mailto:|#)/i.test(rawTarget)) continue;
      const cleanRel = rawTarget.split('#')[0];
      const resolved = path.resolve(path.dirname(docPath), cleanRel);
      const within = path.relative(outDir, resolved);
      if (within.startsWith('..') || path.isAbsolute(within) || !fs.existsSync(resolved)) {
        throw new Error(`Broken markdown link in ${docRel}: ${rawTarget}`);
      }
    }
  }
}

function runIsolatedCheck(outDir) {
  const srcModules = path.join(ROOT, 'node_modules');
  if (!fs.existsSync(srcModules)) {
    throw new Error('Root node_modules is missing; run npm install first');
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'west-lake-delivery-'));
  try {
    fs.cpSync(outDir, tmpDir, { recursive: true });
    fs.symlinkSync(srcModules, path.join(tmpDir, 'node_modules'), 'junction');
    console.log('[check] Running node --test in clean delivery copy...');
    execFileSync(process.execPath, ['--test'], { cwd: tmpDir, stdio: 'inherit' });
    console.log('[check] Running vite build in clean delivery copy...');
    execFileSync(
      process.execPath,
      [path.join(tmpDir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'],
      { cwd: tmpDir, stdio: 'inherit' },
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function main() {
  const { check, outDir } = parseArgs(process.argv.slice(2));
  const files = collectFiles(ROOT);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const manifestLines = [];
  for (const { full, rel } of files) {
    const dest = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(full, dest);
    const size = fs.statSync(dest).size;
    manifestLines.push(`${sha256(dest)}  ${String(size).padStart(10, ' ')}  ${rel}`);
  }
  fs.writeFileSync(path.join(outDir, 'MANIFEST.txt'), `${manifestLines.join('\n')}\n`, 'utf8');

  validateDelivery(outDir);
  console.log(`Packaged ${files.length} files to ${path.relative(ROOT, outDir)} (MANIFEST.txt written).`);
  console.log(`Verified ${REQUIRED_SCREENSHOTS.length} PNG screenshots, docs links, and static assets.`);

  if (check) runIsolatedCheck(outDir);
}

main();
