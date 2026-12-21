import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import { zipSync } from 'three/addons/libs/fflate.module.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const dist = join(root, 'dist');
const output = join(root, 'delivery');
const files = {};
for (const file of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  const key = relative(dist, path).split(sep).join('/');
  if (/(^|\/)\.env|\.map$|\.pem$|\.key$/i.test(key)) throw Error('Unexpected deployment file: '+key);
  files[key] = readFileSync(path);
}
for (const key of ['index.html','assets/west-lake-elevation.bin','assets/west-lake-glo30.bin',
  'assets/ink-song.png','assets/models/trees/ezShoreWillow_v1.glb','draco/draco_decoder.wasm',
  'draco/LICENSE','DEPLOY.txt','NOTICE.txt']) {
  if (!files[key]?.length) throw Error('Missing deployment file: '+key);
}
if (/\b(?:href|src)="\//.test(files['index.html'].toString())) throw Error('Build with --base ./');
files['.nojekyll'] = new Uint8Array();
const archive = zipSync(files, { level: 6 });
const name = `west-lake-v${version}-site.zip`;
mkdirSync(output, { recursive: true });
writeFileSync(join(output, name), archive);
const checksum = createHash('sha256').update(archive).digest('hex');
writeFileSync(join(output, name+'.sha256'), checksum+'  '+name+'\n');
console.log(`delivery/${name} (${Object.keys(files).length} files, ${archive.length} bytes)\nSHA-256 ${checksum}`);
