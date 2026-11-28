import { readFile, writeFile, mkdir, mkdtemp, rm, copyFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'dist');
const OUT_FILE = join(OUT_DIR, 'tyrun.html');
const SITE_DIR = join(OUT_DIR, 'site');

const MODULES = [
  'src/segments.js',
  'src/format.js',
  'src/maths.js',
  'src/select.js',
  'src/state.js',
  'src/persist.js',
  'src/pdf.js',
  'src/views/dom.js',
  'src/views/keypad.js',
  'src/views/list.js',
  'src/views/totals.js',
  'src/views/detail.js',
  'src/views/timepad.js',
  'src/views/saveset.js',
  'src/views/setdetail.js',
  'src/views/print.js',
  'src/views/settings.js',
  'src/main.js',
];

const SITE_ASSETS = [
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'data/seed.json',
  ...MODULES,
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-512-maskable.png',
];

const CODE_ASSETS = ['index.html', 'styles.css', 'manifest.webmanifest', ...MODULES];
const CODE_BUDGET = 150 * 1024;

function transform(source, name) {
  const stripped = source
    .replace(/^\s*import\s+[^;]*?from\s+'[^']+';?\s*$/gm, '')
    .replace(/^\s*export\s*\{[^}]*\};?\s*$/gm, '')
    .replace(/^(\s*)export\s+(?=(async\s+)?(function|const|let|var|class)\b)/gm, '$1');

  if (/^\s*export\s/m.test(stripped)) {
    throw new Error('Unhandled export syntax left in ' + name);
  }
  return '/* ' + name + ' */\n' + stripped.trim() + '\n';
}

function exportedNames(source) {
  const names = new Set();
  const declaration = /^\s*export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm;
  let match;
  while ((match = declaration.exec(source))) names.add(match[1]);
  const list = /^\s*export\s*\{([^}]*)\}/gm;
  while ((match = list.exec(source))) {
    match[1]
      .split(',')
      .map((part) => part.trim().split(/\s+as\s+/)[0].trim())
      .filter(Boolean)
      .forEach((name) => names.add(name));
  }
  return names;
}

function importedNames(source) {
  const imports = [];
  const pattern = /^\s*import\s+(?:\*\s+as\s+([A-Za-z0-9_$]+)|\{([^}]*)\})\s+from\s+'([^']+)'/gm;
  let match;
  while ((match = pattern.exec(source))) {
    const [, namespace, list, from] = match;
    if (namespace) {
      imports.push({ namespace, names: [], from });
      continue;
    }
    const names = list
      .split(',')
      .map((part) => part.trim().split(/\s+as\s+/)[0].trim())
      .filter(Boolean);
    imports.push({ namespace: null, names, from });
  }
  return imports;
}

async function checkSyntax(sources) {
  const folder = await mkdtemp(join(tmpdir(), 'tyrun-build-'));
  for (const [name, source] of sources) {
    const file = join(folder, name.replace(/[^a-z0-9]/gi, '_') + '.mjs');
    await writeFile(file, source, 'utf8');
    try {
      await run(process.execPath, ['--check', file]);
    } catch (error) {
      throw new Error(name + ' has a syntax error:\n' + (error.stderr || error.message));
    }
  }
}

function buildDate(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return day + ' ' + month + ' ' + year + ', ' + hours + ':' + minutes;
}

async function assetVersion(release) {
  const hash = createHash('sha256');
  hash.update(release);
  for (const asset of SITE_ASSETS) {
    hash.update(asset);
    hash.update(await readFile(join(ROOT, asset)));
  }
  hash.update(await readFile(join(ROOT, 'sw.js')));
  return hash.digest('hex').slice(0, 10);
}

async function build() {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  const css = await readFile(join(ROOT, 'styles.css'), 'utf8');
  const icon = await readFile(join(ROOT, 'icons', 'icon-180.png'));
  const manifest = JSON.parse(await readFile(join(ROOT, 'manifest.webmanifest'), 'utf8'));
  const seed = JSON.parse(await readFile(join(ROOT, 'data', 'seed.json'), 'utf8'));
  const packageJson = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'));
  const release = packageJson.version || '0.0.0';
  const buildNumber = String(packageJson.build || 1);

  const sources = new Map();
  for (const name of MODULES) {
    sources.set(name, await readFile(join(ROOT, name), 'utf8'));
  }

  for (const [name, source] of sources) {
    for (const entry of importedNames(source)) {
      const target = normalize(join(dirname(name), entry.from));
      if (!MODULES.includes(target)) {
        throw new Error(name + ' imports from a module that is not bundled: ' + entry.from);
      }
      if (entry.namespace) continue;
      const available = exportedNames(sources.get(target));
      for (const imported of entry.names) {
        if (!available.has(imported)) {
          throw new Error(name + ' imports ' + imported + ' which ' + target + ' does not export');
        }
      }
    }
  }

  await checkSyntax(sources);

  const parts = [];
  for (const name of MODULES) {
    parts.push(transform(sources.get(name), name));
  }

  const script = [
    '<script>',
    'window.__TYRUN_INLINE__ = true;',
    'window.__TYRUN_SEED__ = ' + JSON.stringify(seed) + ';',
    '(function () {',
    "'use strict';",
    parts.join('\n'),
    '})();',
    '</script>',
  ].join('\n');

  const iconData = 'data:image/png;base64,' + icon.toString('base64');
  const manifestData =
    'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(manifest));

  const version = await assetVersion(release);
  const versionTag = '<meta name="app-version" content="' + release + '" />';
  const buildTag = '<meta name="app-build" content="' + buildNumber + '" />';
  const dateTag = '<meta name="app-build-date" content="' + buildDate() + '" />';

  const siteHtml = html
    .replace('<meta name="app-version" content="dev" />', versionTag)
    .replace('<meta name="app-build" content="dev" />', buildTag)
    .replace('<meta name="app-build-date" content="unknown" />', dateTag);

  const output = siteHtml
    .replace('<link rel="stylesheet" href="styles.css" />', '<style>\n' + css + '\n</style>')
    .replace('<link rel="manifest" href="manifest.webmanifest" />', '<link rel="manifest" href="' + manifestData + '" />')
    .replace('<link rel="apple-touch-icon" href="icons/icon-180.png" />', '<link rel="apple-touch-icon" href="' + iconData + '" />')
    .replace('<link rel="icon" href="icons/icon-192.png" />', '<link rel="icon" href="' + iconData + '" />')
    .replace('<script type="module" src="src/main.js"></script>', script);

  await mkdir(OUT_DIR, { recursive: true });
  await writeFile(OUT_FILE, output, 'utf8');

  const swSource = await readFile(join(ROOT, 'sw.js'), 'utf8');
  if (!/const CACHE = '[^']+';/.test(swSource)) {
    throw new Error('sw.js has no CACHE constant to replace');
  }
  const sw = swSource.replace(/const CACHE = '[^']+';/, "const CACHE = 'tyrun-" + version + "';");

  await rm(SITE_DIR, { recursive: true, force: true });
  for (const asset of SITE_ASSETS) {
    const target = join(SITE_DIR, asset);
    await mkdir(dirname(target), { recursive: true });
    if (asset === 'index.html') {
      await writeFile(target, siteHtml, 'utf8');
      continue;
    }
    await copyFile(join(ROOT, asset), target);
  }
  await writeFile(join(SITE_DIR, 'sw.js'), sw, 'utf8');
  await mkdir(join(SITE_DIR, 'dist'), { recursive: true });
  await writeFile(join(SITE_DIR, 'dist', 'tyrun.html'), output, 'utf8');

  let codeBytes = 0;
  for (const asset of CODE_ASSETS) {
    codeBytes += (await readFile(join(ROOT, asset))).length;
  }
  const kb = (codeBytes / 1024).toFixed(1);
  if (codeBytes > CODE_BUDGET) {
    throw new Error('code bundle is ' + kb + ' KB, over the 150 KB budget');
  }

  console.log('built ' + OUT_FILE + ' (' + (Buffer.byteLength(output) / 1024).toFixed(1) + ' KB, single file)');
  console.log(
    'built ' + SITE_DIR + ' (version ' + release + ', build ' + buildNumber + ', cache tyrun-' + version + ')'
  );
  console.log('code bundle ' + kb + ' KB of the 150 KB budget');
}

build().catch((error) => {
  console.error(error);
  process.exit(1);
});
