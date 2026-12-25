// Layering test. It reads every .js, .mjs and .ts file in the repo as text,
// collects the import specifiers, and checks the rules listed under
// "Layering" in AGENTS.md. It needs no packages.
//
// Limits: this is a text scan. It sees an import statement only when the
// statement starts its line. It does not see an import built at run time
// from a string that is not a literal, or a `require` call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const root = join(import.meta.dirname, '..');
const SKIPPED_FOLDERS = new Set(['node_modules', 'dist', '.git']);

// Three patterns, in this order: a static import or re-export that has a
// `from` clause (type-only ones too), a bare import for side effects, and a
// dynamic import call whose argument is a string literal.
const IMPORT = new RegExp([
  /^[ \t]*(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"]+)['"]/,
  /^[ \t]*import\s*['"]([^'"]+)['"]/,
  /\bimport\s*\(\s*['"`]([^'"`$]+)['"`]\s*\)/,
].map(pattern => pattern.source).join('|'), 'gm');

function listSources(folder = '') {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap(entry => {
    const path = posix.join(folder, entry.name);
    if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : listSources(path);
    return /\.(js|mjs|ts)$/.test(entry.name) ? [path] : [];
  });
}

// One entry per import: the file, the specifier as written, and the repo path
// it points to. The target is null for Node built-ins and packages.
const files = listSources().sort();
const imports = files.flatMap(file => {
  const text = readFileSync(join(root, file), 'utf8');
  return [...text.matchAll(IMPORT)].map(match => {
    const spec = match[1] || match[2] || match[3];
    const target = spec.startsWith('.') ? posix.join(posix.dirname(file), spec) : null;
    return { file, spec, target };
  });
});
const local = imports.filter(entry => entry.target);
const inFolder = (path, ...folders) => folders.some(folder => path.startsWith(folder));
const report = (offenders, fix) => '\n' + offenders.map(({ file, spec }) => `${file} imports '${spec}'. ${fix}`).join('\n');

function rule(name, offenders, fix) {
  test(name, () => assert.equal(offenders.length, 0, report(offenders, fix)));
}

test('the scan finds the code', () => {
  // A scanner that finds nothing would pass every rule below. When this test
  // was written the scan saw 32 files and 138 imports, 39 of them between
  // repo files. The floors sit under those numbers so that small changes pass.
  assert.ok(files.length >= 25, `Only ${files.length} source files found. The file scan in this test is broken.`);
  assert.ok(imports.length >= 100, `Only ${imports.length} imports found. The import pattern in this test is broken.`);
  assert.ok(local.length >= 30, `Only ${local.length} imports between repo files found. The import pattern in this test is broken.`);
});

test('no import loops', () => {
  const targets = new Map(files.map(file => [file, local.filter(entry => entry.file === file).map(entry => entry.target)]));
  const finished = new Set();
  const findLoop = (file, trail) => {
    if (trail.includes(file)) return [...trail.slice(trail.indexOf(file)), file];
    if (finished.has(file)) return null;
    finished.add(file);
    for (const target of targets.get(file) || []) {
      const loop = findLoop(target, [...trail, file]);
      if (loop) return loop;
    }
    return null;
  };
  for (const file of files) {
    const loop = findLoop(file, []);
    assert.equal(loop, null, `Import loop: ${loop?.join(' -> ')}. Fix: move the shared code into the file nearer the core, or pass the value in as an argument, so the imports run one way.`);
  }
});

rule('packages/domain imports nothing else in this repo',
  local.filter(entry => inFolder(entry.file, 'packages/domain/') && !inFolder(entry.target, 'packages/domain/')),
  'packages/domain is the core. Fix: keep the import in the outer file and pass the data in as an argument, or move the code that needs it out of packages/domain.');

rule('packages/keypad-model imports packages/domain only',
  local.filter(entry => inFolder(entry.file, 'packages/keypad-model/') && !inFolder(entry.target, 'packages/domain/', 'packages/keypad-model/')),
  'The emulator and the future device share packages/keypad-model. Fix: do the outer work in the caller (server.ts, public/ or another package) and pass the result in.');

rule('packages do not import outward',
  local.filter(entry => inFolder(entry.file, 'packages/') && !inFolder(entry.target, 'packages/')),
  'Code under packages/ must not import server.ts, public/, scripts/, tests/ or any other file outside packages/. Fix: move the shared code into a package, or have the outer file pass the value in.');

rule('only tests import from tests/',
  local.filter(entry => !inFolder(entry.file, 'tests/') && inFolder(entry.target, 'tests/')),
  'Only files under tests/ may import from tests/. Fix: move the helper out of tests/ into the package that owns the job.');

test('files the browser loads import no Node built-ins or packages', () => {
  // scripts/build.mjs lists the files it inlines into dist/index.html. The
  // local server sends the same files to the browser. A browser cannot load
  // a `node:` module or a package, so these files may import by relative
  // path only.
  const list = /sourceFiles\s*=\s*\[([^\]]*)\]/.exec(readFileSync(join(root, 'scripts/build.mjs'), 'utf8'));
  const browserFiles = [...(list?.[1] || '').matchAll(/['"]([^'"]+)['"]/g)].map(match => match[1]);
  assert.ok(browserFiles.length > 0 && browserFiles.every(file => files.includes(file)),
    'Could not read the sourceFiles list in scripts/build.mjs. Fix: update this test to match the build script.');
  const offenders = imports.filter(entry => browserFiles.includes(entry.file) && !entry.target);
  assert.equal(offenders.length, 0, report(offenders,
    'The browser loads this file and cannot load Node built-ins or packages. Fix: move the code that needs the import into server.ts or a package the browser does not load.'));
});
