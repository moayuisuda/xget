// Build the static files in a fresh Pages output directory, separate from the proxy source.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { handRefSiteType } from '../src/utils/handref.js';

const [repo, output] = process.argv.slice(2);
const git = (...args) => execFileSync('git', args, { cwd: repo, maxBuffer: 25 * 1024 * 1024 });
const prefix = '/gh/moayuisuda/handref-assets/raw';
const routes = [];
const headers = [];

function publish(revision, file, type) {
  const path = `${prefix}/${revision}/${file}`;
  const bytes = git('show', `${revision}:${file}`);
  if (!bytes.length) throw new Error(`Empty asset: ${path}`);
  const target = join(output, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, bytes);
  routes.push(path);
  headers.push(`${path}
  Content-Type: ${type}
  Access-Control-Allow-Origin: *
  Cache-Control: public, max-age=31536000, immutable
  X-Content-Type-Options: nosniff
`);
}

// Site and camera files are published independently. HEAD usually names only one of them.
const site = git('log', '-1', '--format=%H', '--', 'site').toString().trim();
const files = git('ls-tree', '-r', '--name-only', site, '--', 'site').toString().trim().split('\n');
for (const file of files) {
  const type = handRefSiteType(`${prefix}/${site}/${file}`);
  if (type) publish(site, file, type);
}
for (const module of ['three', 'mediapipe']) {
  if (!routes.some(path => path.includes(`/site/assets/${module}-`) && path.endsWith('.js'))) {
    throw new Error(`Missing HandRef module: ${module}`);
  }
}

const runtime = git('log', '-1', '--format=%H', '--', 'mediapipe', 'models').toString().trim();
const versions = git('ls-tree', '--name-only', `${runtime}:mediapipe`)
  .toString()
  .trim()
  .split('\n');
const version = versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid MediaPipe version');
for (const file of [
  `mediapipe/${version}/vision_wasm_internal.js.gzip`,
  `mediapipe/${version}/vision_wasm_internal.wasm.gzip`,
  'models/hand_landmarker.task.gzip'
]) {
  publish(runtime, file, 'application/octet-stream');
}

// Pages limits each route to 100 characters. Scope wildcards to the pinned asset directories.
const exclude = [
  `${prefix}/${site}/site/assets/*`,
  `${prefix}/${site}/site/models/*`,
  ...routes.filter(path => path.endsWith('.png')),
  `${prefix}/${runtime}/mediapipe/${version}/*`,
  `${prefix}/${runtime}/models/hand_*`
];
writeFileSync(
  join(output, '_routes.json'),
  JSON.stringify({ version: 1, include: ['/*'], exclude })
);
writeFileSync(join(output, '_headers'), headers.join('\n'));
console.log(`Published ${routes.length} static paths for site ${site} and runtime ${runtime}`);
