// node --test test/*.test.mjs  — checks that resolve.mjs recognises each way sf can be installed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const resolver = fileURLToPath(new URL('../resolve.mjs', import.meta.url));
const root = realpathSync(mkdtempSync(join(tmpdir(), 'sf-turbo-')));
const norm = (p) => p.replace(/\\/g, '/');
const noSymlinks = { skip: process.platform === 'win32' && 'symlinks need admin on Windows' };

function pkg(dir, version) {
  mkdirSync(join(dir, 'bin'), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@salesforce/cli', version }));
  writeFileSync(join(dir, 'bin', 'run.js'), '');
}
function resolve(sfPath, env = {}) {
  const out = execFileSync(process.execPath, [resolver, sfPath, '/cache'], {
    encoding: 'utf8',
    env: { ...process.env, SF_TURBO_TEST_DATADIR: join(root, 'no-data'), ...env },
  });
  return Object.fromEntries([...out.matchAll(/^SF_TURBO_(\w+)='(.*)'$/gm)].map((m) => [m[1], m[2].replace(/\r$/, '')]));
}

test('npm on macOS/Linux (symlink to bin/run.js)', noSymlinks, () => {
  const p = join(root, 'npm-unix');
  pkg(join(p, 'lib/node_modules/@salesforce/cli'), '2.163.1');
  mkdirSync(join(p, 'bin'));
  symlinkSync('../lib/node_modules/@salesforce/cli/bin/run.js', join(p, 'bin', 'sf'));
  const r = resolve(join(p, 'bin', 'sf'));
  assert.equal(r.KIND, 'npm');
  assert.match(r.ENTRY, /@salesforce\/cli\/bin\/run\.js$/);
  assert.equal(r.VERSION, '2.163.1');
  assert.equal(r.NODE, norm(process.execPath));
});

test('npm on Windows (sh shim next to node_modules)', () => {
  const p = join(root, 'npm-win');
  pkg(join(p, 'node_modules/@salesforce/cli'), '2.163.1');
  writeFileSync(join(p, 'sf'), '#!/bin/sh\n');
  const r = resolve(join(p, 'sf'), { SF_TURBO_TEST_PLATFORM: 'win32' });
  assert.equal(r.KIND, 'npm');
  assert.equal(r.WATCH, norm(join(p, 'sf')));
});

test('installer without autoupdate uses its bundled node', noSymlinks, () => {
  const p = join(root, 'inst');
  pkg(join(p, 'sf'), '2.160.0');
  writeFileSync(join(p, 'sf/bin/sf'), '#!/usr/bin/env bash\n');
  symlinkSync(process.execPath, join(p, 'sf/bin/node'));
  mkdirSync(join(p, 'usrbin'));
  symlinkSync('../sf/bin/sf', join(p, 'usrbin/sf'));
  const r = resolve(join(p, 'usrbin/sf'));
  assert.equal(r.KIND, 'installer');
  assert.equal(r.ENTRY, norm(join(p, 'sf/bin/run.js')));
  assert.equal(r.NODE, norm(join(p, 'sf/bin/node')));
  assert.equal(r.VERSION, '2.160.0');
});

test('installer autoupdated on Windows follows client/bin/sf.cmd', () => {
  const p = join(root, 'inst-win');
  pkg(join(p, 'pf/sf'), '2.150.0');
  writeFileSync(join(p, 'pf/sf/bin/sf'), '#!/usr/bin/env bash\n');
  const data = join(p, 'LocalAppData/sf');
  pkg(join(data, 'client/2.171.2-def'), '2.171.2');
  mkdirSync(join(data, 'client/bin'), { recursive: true });
  writeFileSync(
    join(data, 'client/bin/sf.cmd'),
    '@echo off\r\nset SF_REDIRECTED=1\r\n"%~dp0..\\2.171.2-def\\bin\\sf.cmd" %*\r\n'
  );
  const r = resolve(join(p, 'pf/sf/bin/sf'), { SF_TURBO_TEST_PLATFORM: 'win32', SF_TURBO_TEST_DATADIR: data });
  assert.equal(r.KIND, 'installer-autoupdated');
  assert.equal(r.ENTRY, norm(join(data, 'client/2.171.2-def/bin/run.js')));
  assert.equal(r.VERSION, '2.171.2');
  assert.equal(r.WATCH, norm(join(data, 'client/bin/sf.cmd')));
});

test('unknown layouts fall back to the normal sf', () => {
  const p = join(root, 'volta');
  mkdirSync(p);
  writeFileSync(join(p, 'sf'), 'binary');
  assert.equal(resolve(join(p, 'sf')).KIND, 'unknown');
  assert.equal(resolve('').KIND, 'unknown');
});
