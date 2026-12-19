import os from 'node:os';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rename, writeFile, rm, readdir, unlink, lstat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { catalog, run } from './models.js';

export const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
export const dataRoot = path.join(home, 'gigaam-dictation');
const win = process.platform === 'win32';
const mac = process.platform === 'darwin';
const intelMac = mac && process.arch === 'x64';
const threads = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2)));
export const providers = ['cpu', ...(win && process.arch === 'x64' ? ['cuda', 'directml'] : []), ...(mac ? ['coreml'] : [])];
export const defaults = {
  provider: 'cpu', model: 'gigaam-v4-fp16', threads, idle: 60, preview: 'balanced',
  autoDownload: true, debug: false, proxy: '', microphone: '', preload: false,
};
const file = root => path.join(root, 'settings.json');

export function normalize(input) {
  const s = Object.fromEntries(Object.keys(defaults).map(k => [k, input[k] ?? defaults[k]]));
  if (!providers.includes(s.provider) || !catalog.has(s.model) ||
      !Number.isInteger(s.threads) || s.threads < 1 || s.threads > 32 ||
      !Number.isInteger(s.idle) || s.idle < -1 || s.idle > 3600 ||
      !['live', 'balanced', 'eco', 'final'].includes(s.preview) ||
      ['debug', 'preload', 'autoDownload'].some(k => typeof s[k] !== 'boolean') ||
      typeof s.microphone !== 'string' || s.microphone.length > 512 ||
      typeof s.proxy !== 'string' || s.proxy.length > 512) throw Error('Проверьте параметры диктовки.');
  if (s.proxy) {
    let url;
    try { url = new URL(s.proxy); } catch { /* reject below */ }
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) throw Error('Нужен HTTP(S) прокси без пароля, пути и параметров.');
    s.proxy = url.origin;
  }
  return s;
}

export function readSettings(root) {
  if (!existsSync(file(root))) return { ...defaults };
  try { return normalize(JSON.parse(readFileSync(file(root), 'utf8'))); }
  catch { return { ...defaults, autoDownload: false }; }
}

export async function writeSettings(root, input) {
  const settings = normalize(input);
  await mkdir(root, { recursive: true });
  const tmp = file(root) + '.' + randomUUID();
  try {
    await writeFile(tmp, JSON.stringify(settings), { mode: 0o600, flag: 'wx' });
    await rename(tmp, file(root));
  } finally { await rm(tmp, { force: true }); }
  return settings;
}

function findPython() {
  const bundled = path.join(home, 'dsh-runtimes', 'dsh-primary-runtime', 'dependencies', 'python');
  const candidates = win ? [path.join(bundled, 'python.exe')] :
    ['bin/python3', 'bin/python3.12', 'python3'].map(f => path.join(bundled, f))
      .concat(['/opt/homebrew/bin/python3.12', '/usr/local/bin/python3.12']);
  return process.env.GIGAAM_PYTHON || candidates.find(f => existsSync(f)) || (win ? 'python.exe' : 'python3');
}

export function runtime(root, settings) {
  const kind = ['cpu', 'coreml'].includes(settings.provider) ? 'cpu' : settings.provider;
  const python = findPython();
  const ort = kind === 'cuda' ? 'onnxruntime-gpu[cuda,cudnn]==1.32.0' :
    kind === 'directml' ? 'onnxruntime-directml==1.24.4' :
      intelMac ? 'onnxruntime==1.23.2' : 'onnxruntime==1.32.0';
  const packages = [ort, 'numpy==2.2.6', 'sentencepiece==0.2.1'];
  const deps = path.join(root, 'runtime', [process.platform, process.arch, kind, 'v1'].join('-'));
  const ready = ['.ready', 'onnxruntime/__init__.py', 'sentencepiece/__init__.py', 'numpy/__init__.py']
    .every(f => existsSync(path.join(deps, f)));
  return { python, deps, ready, packages };
}

export async function install(root, settings, signal) {
  const { python, deps: target, ready, packages } = runtime(root, settings);
  if (ready) return;
  const proxy = settings.proxy;
  const env = proxy ? { HTTPS_PROXY: proxy, https_proxy: proxy, NO_PROXY: '', no_proxy: '' } : {};
  const probe = ['-I', '-B', '-c', 'import sys, pip;sys.exit(0 if sys.version_info[:2]==(3,12) else 1)'];
  if (await run(python, probe, { signal, timeout: 15000 }).catch(() => 1) !== 0) {
    throw Error('Нужен Python 3.12 с pip. Установите среду DSH или укажите GIGAAM_PYTHON.');
  }
  const stage = target + '.install';
  const deps = path.join(stage, 'packages');
  await purge(stage);
  await mkdir(deps, { recursive: true });
  try {
    const code = await run(python, ['-I', '-B', '-m', 'pip', '--disable-pip-version-check', '--no-input',
      'install', '--only-binary=:all:', '--no-compile', '--no-cache-dir', '--target', deps, ...packages],
      { signal, env: { ...env, TEMP: stage, TMP: stage, TMPDIR: stage } });
    if (code !== 0) throw Error('Не удалось установить библиотеки из PyPI. Проверьте прокси, архитектуру и свободное место.');
    const check = 'import sys;sys.path.insert(0,sys.argv[1]);import numpy,onnxruntime,sentencepiece';
    if (await run(python, ['-I', '-B', '-c', check, deps], { signal }) !== 0) throw Error('Библиотеки не загрузились. Проверьте совместимость Python и устройства.');
    for (const name of await readdir(deps)) {
      if (name.endsWith('.whl')) await unlink(path.join(deps, name));
    }
    signal?.throwIfAborted();
    await writeFile(path.join(deps, '.ready'), packages.join('\n'));
    await purge(target);
    await rename(deps, target);
  } finally { await purge(stage); }
}

async function purge(target) {
  const stat = await lstat(target).catch(err => { if (err.code !== 'ENOENT') throw err; });
  if (!stat) return;
  if (!stat.isDirectory()) throw Error('Некорректный каталог библиотек.');
  await rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 180 });
}

export async function clearRuntime(root, settings) {
  const { deps } = runtime(root, settings);
  await purge(deps + '.install');
  await purge(deps);
}

export async function cleanStaging(root) {
  if (!existsSync(root)) return;
  for (const provider of providers) {
    const { deps } = runtime(root, { provider });
    await purge(deps + '.install');
  }
  for (const name of await readdir(root)) {
    if (/^settings\.json\.[0-9a-f-]{36}$/.test(name)) await unlink(path.join(root, name));
  }
}
