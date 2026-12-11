#!/usr/bin/env node
// sf-turbo resolver: figures out how `sf` is installed and prints shell assignments
// (sourced by sf-turbo.sh) so the `sf` function can call node + run.js directly.
//
// Usage: node resolve.mjs <path of sf found on PATH> <cache dir>
//
// Handles:
//   npm (macOS/Linux)     .../bin/sf -> .../node_modules/@salesforce/cli/bin/run.js (symlink)
//   npm (Windows)         <prefix>/sf (sh shim) + <prefix>/node_modules/@salesforce/cli/bin/run.js
//   installer (all OS)    <root>/bin/sf (+ sf.cmd) + <root>/bin/run.js, optionally autoupdated into
//                         <dataDir>/client/<version>/ with <dataDir>/client/bin/sf(.cmd) pointing to it
// Anything else prints SF_TURBO_KIND=unknown and the shell function falls back to the normal `sf`.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const platform = process.env.SF_TURBO_TEST_PLATFORM ?? process.platform; // test hook
const isWin = platform === 'win32';
const [sfPath, cacheDir] = process.argv.slice(2);

const fwd = (p) => (isWin ? p.replace(/\\/g, '/') : p); // C:/x/y works in Git Bash and in node.exe
const q = (v) => `'${String(v ?? '').replace(/'/g, `'\\''`)}'`;
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return undefined;
  }
};
const isSfRoot = (dir) => readJson(join(dir, 'package.json'))?.name === '@salesforce/cli';
const firstExisting = (...paths) => paths.find((p) => p && existsSync(p));
const runIn = (binDir) => firstExisting(join(binDir, 'run.js'), join(binDir, 'run'));

function out(fields) {
  for (const [k, v] of Object.entries(fields)) process.stdout.write(`SF_TURBO_${k}=${q(v)}\n`);
}

function nodeVersion(nodeBin) {
  if (nodeBin === process.execPath) return process.versions.node;
  try {
    return execFileSync(nodeBin, ['-p', 'process.versions.node'], { encoding: 'utf8', timeout: 15000 }).trim();
  } catch {
    return '';
  }
}

// Node >= 22.1 supports NODE_COMPILE_CACHE (module.enableCompileCache landed in 22.1.0).
function supportsCompileCache(v) {
  const [maj, min] = v.split('.').map(Number);
  return maj > 22 || (maj === 22 && min >= 1);
}

function dataDir() {
  if (process.env.SF_TURBO_TEST_DATADIR) return process.env.SF_TURBO_TEST_DATADIR;
  if (isWin) return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'sf');
  return join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'sf');
}

function resolveInstall() {
  if (!sfPath) return undefined;
  let real;
  try {
    real = realpathSync(sfPath);
  } catch {
    return undefined;
  }

  // 1) npm on macOS/Linux: PATH entry is a symlink straight to bin/run.js
  if (/^run(\.js)?$/.test(basename(real)) && isSfRoot(dirname(dirname(real)))) {
    return { kind: 'npm', entry: real, node: process.execPath, binpath: '', watch: sfPath };
  }

  const dir = dirname(real);

  // 2) npm on Windows (sh/cmd shims live next to node_modules in the npm prefix)
  const npmEntry = join(dir, 'node_modules', '@salesforce', 'cli', 'bin', 'run.js');
  if (existsSync(npmEntry) && isSfRoot(dirname(dirname(npmEntry)))) {
    const node = firstExisting(join(dir, isWin ? 'node.exe' : 'node')) ?? process.execPath;
    return { kind: 'npm', entry: npmEntry, node, binpath: '', watch: sfPath };
  }

  // 3) oclif installer (.pkg / .exe / tarball): <root>/bin/sf + <root>/bin/run(.js)
  const baseRun = runIn(dir);
  if (baseRun && isSfRoot(dirname(dir))) {
    const clientRoot = process.env.SF_OCLIF_CLIENT_HOME || join(dataDir(), 'client');
    const clientBin = join(clientRoot, 'bin', isWin ? 'sf.cmd' : 'sf');
    let binDir = dir;
    let kind = 'installer';
    let binpath = join(dir, isWin ? 'sf.cmd' : 'sf');
    if (existsSync(clientBin)) {
      // same regex @oclif/plugin-update uses to read the active version back from the client bin script
      const m = /\.\.[/\\|](.+)[/\\|]bin/.exec(readFileSync(clientBin, 'utf8'));
      const vBin = m && join(clientRoot, m[1], 'bin');
      if (vBin && runIn(vBin) && isSfRoot(dirname(vBin))) {
        binDir = vBin;
        kind = 'installer-autoupdated';
        binpath = clientBin;
      }
    }
    const entry = runIn(binDir);
    const node =
      firstExisting(
        !isWin && join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'oclif', 'node', 'node-custom'),
        join(binDir, isWin ? 'node.exe' : 'node'),
        join(dir, isWin ? 'node.exe' : 'node')
      ) ?? process.execPath;
    return { kind, entry, node, binpath, watch: existsSync(clientBin) ? clientBin : sfPath };
  }
  return undefined;
}

const r = resolveInstall();
if (!r) {
  out({ KIND: 'unknown', ENTRY: '', NODE: '', BINPATH: '', WATCH: fwd(sfPath ?? ''), VERSION: '', NODE_VERSION: '', COMPILE_CACHE: '' });
} else {
  const nv = nodeVersion(r.node);
  const root = dirname(dirname(r.entry));
  out({
    KIND: r.kind,
    ENTRY: fwd(r.entry),
    NODE: fwd(r.node),
    BINPATH: fwd(r.binpath),
    WATCH: fwd(r.watch),
    VERSION: readJson(join(root, 'package.json'))?.version ?? '',
    NODE_VERSION: nv,
    COMPILE_CACHE: cacheDir && supportsCompileCache(nv) ? fwd(join(cacheDir, 'node-compile-cache')) : '',
  });
}
