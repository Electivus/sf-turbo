#!/usr/bin/env node
// sf-turbo doctor: explains what makes *this* sf installation slow and what to do about it.
// Usage: node doctor.mjs <path of sf on PATH>   (env SF_TURBO_STATE = resolved.sh written by resolve.mjs)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

const isWin = process.platform === 'win32';
const readJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return undefined;
  }
};
const state = {};
try {
  for (const line of readFileSync(process.env.SF_TURBO_STATE ?? '', 'utf8').split('\n')) {
    const m = /^SF_TURBO_(\w+)='(.*)'$/.exec(line);
    if (m) state[m[1]] = m[2].replace(/'\\''/g, "'");
  }
} catch {
  /* not resolved yet */
}

const tips = [];
const ok = (s) => console.log(`  ok   ${s}`);
const warn = (s, tip) => {
  console.log(`  !!   ${s}`);
  if (tip) tips.push(tip);
};
const info = (s) => console.log(`       ${s}`);

console.log('== Instalação');
if (!state.KIND || state.KIND === 'unknown') {
  warn(
    `não reconheci a instalação do sf em ${process.argv[2] || '(sf não está no PATH)'}`,
    'sf-turbo só acelera instalações via npm ou via instalador oficial; nas demais o sf normal é usado.'
  );
} else {
  ok(`${state.KIND}  @salesforce/cli ${state.VERSION}  node ${state.NODE_VERSION}`);
  info(`entry ${state.ENTRY}`);
  const [maj, min] = (state.NODE_VERSION || '0.0').split('.').map(Number);
  if (state.COMPILE_CACHE) {
    let n = 0;
    try {
      for (const d of readdirSync(state.COMPILE_CACHE)) n += readdirSync(join(state.COMPILE_CACHE, d)).length;
    } catch {
      /* empty cache */
    }
    ok(`NODE_COMPILE_CACHE ativo (${n} módulos em cache) em ${state.COMPILE_CACHE}`);
  } else {
    warn(
      `node ${state.NODE_VERSION} não tem compile cache`,
      'Atualize o Node para 22 LTS (>= 22.1) ou 24 LTS: o compile cache sozinho corta ~15-25% do tempo de carga.'
    );
  }
  if (maj < 22) warn(`node ${state.NODE_VERSION} < 22: o próprio sf exige Node >= 22`);
}

console.log('\n== Variáveis e config');
const env = process.env;
const globalCfg = readJson(join(homedir(), '.sf', 'config.json')) ?? {};
if (env.SF_DISABLE_TELEMETRY === 'true' || globalCfg['disable-telemetry'] === 'true' || globalCfg['disable-telemetry'] === true) {
  ok('telemetria desligada globalmente (vale também para VS Code/scripts)');
} else {
  warn(
    'telemetria ligada fora do sf-turbo (VS Code, scripts, CI)',
    'Rode uma vez: sf config set disable-telemetry true --global   (evita um processo node extra de ~1-2s de CPU depois de CADA comando, inclusive os que o VS Code dispara).'
  );
}
if (env.SF_AUTOUPDATE_DISABLE === 'true' && env.SF_DISABLE_AUTOUPDATE !== 'true' && state.KIND === 'npm') {
  warn(
    'SF_AUTOUPDATE_DISABLE=true sem SF_DISABLE_AUTOUPDATE numa instalação npm',
    'Bug do @salesforce/cli: em instalações npm, só SF_AUTOUPDATE_DISABLE=true faz o hook do oclif disparar "sf update --autoupdate" em background. Defina também SF_DISABLE_AUTOUPDATE=true.'
  );
}
const nEnv = Object.keys(env).length;
info(`${nEnv} variáveis de ambiente (cada uma custa um pouco na leitura de config do sf; não é algo a mexer)`);

console.log('\n== Plugins de usuário (rodam a cada comando se tiverem hooks)');
const dataDir = isWin
  ? join(env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'sf')
  : join(env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'sf');
const userPjson = readJson(join(dataDir, 'package.json'));
const perCommandHooks = ['init', 'prerun', 'preparse', 'postrun', 'finally'];
const plugins = (userPjson?.oclif?.plugins ?? []).map((p) => (typeof p === 'string' ? { name: p, type: 'user' } : p));
if (!plugins.length) ok('nenhum plugin de usuário/JIT instalado');
for (const p of plugins) {
  const root = p.type === 'link' ? p.root : join(dataDir, 'node_modules', ...p.name.split('/'));
  const pj = readJson(join(root ?? '', 'package.json')) ?? {};
  const hooks = Object.keys(pj.oclif?.hooks ?? {}).filter((h) => perCommandHooks.includes(h));
  const noManifest = !existsSync(join(root ?? '', 'oclif.manifest.json'));
  const label = `${p.name}@${pj.version ?? '?'}${p.type === 'link' ? ' (link)' : ''}`;
  if (hooks.length) {
    warn(
      `${label}: hooks em ${hooks.join(', ')} -> custo em TODO comando sf`,
      p.type === 'link' ? `Se não usa ${p.name} no dia a dia: sf plugins unlink ${p.name}` : `Se não usa ${p.name} no dia a dia: sf plugins uninstall ${p.name}`
    );
  } else ok(label);
  if (noManifest)
    warn(
      `${label}: sem oclif.manifest.json -> o oclif importa todos os comandos dele na inicialização`,
      p.type === 'link' ? `Plugin linkado: rode "npx oclif manifest" nele ou desfaça o link (sf plugins unlink ${p.name}).` : undefined
    );
}

if (isWin) {
  console.log('\n== Windows');
  const root = state.ENTRY ? dirname(dirname(state.ENTRY)) : '(raiz do sf)';
  let files = '?';
  try {
    files = readdirSync(join(root, 'node_modules')).length + ' pacotes no topo';
  } catch {
    /* ignore */
  }
  info(`O sf abre milhares de arquivos .js por comando (${files}). Antivírus em tempo real (Defender) inspeciona cada um.`);
  tips.push(
    `Se o TI permitir: exclusão do Defender para ${root} e para o processo node.exe (ou instalar o sf num Dev Drive). Em máquina corporativa costuma ser a maior diferença, mas depende de política.`
  );
}

console.log('\n== Recomendações');
if (!tips.length) console.log('  nada pendente além do que o sf-turbo já faz.');
tips.forEach((t, i) => console.log(`  ${i + 1}. ${t}`));
