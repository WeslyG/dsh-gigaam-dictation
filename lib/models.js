import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync, lstatSync } from 'node:fs';
import { mkdir, rename, unlink, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { proxyEnv } from './proxy.js';

const folder = new URL('../models-catalog/', import.meta.url);
const key = /^[a-z0-9][a-z0-9-]{0,60}$/;
const expected = ['LICENSE', 'advance.onnx', 'config.json', 'e2e_tokenizer.model', 'encoder.onnx', 'mel_filters.npy', 'raw_tokenizer.model'];
export function readCatalog() {
  const entries = new Map();
  for (const file of readdirSync(folder).filter(f => f.endsWith('.json'))) {
    const model = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    if (model.adapter !== 'moonbox-rnnt-v4' || !/^[\w-]+\/[\w.-]+$/.test(model.repo) ||
        !/^[a-f0-9]{40}$/.test(model.revision)) throw Error('Invalid model manifest');
    for (const [variant, custom] of Object.entries(model.variants)) {
      const id = file.slice(0, -5) + '-' + variant;
      const files = { ...model.common, ...custom };
      if (!key.test(id) || !key.test(variant) || entries.has(id) ||
          Object.keys(files).sort().join() !== expected.join() ||
          !Object.values(files).every(([n, hash]) => Number.isSafeInteger(n) && n > 0 && /^[a-f0-9]{64}$/.test(hash))) {
        throw Error('Invalid model files');
      }
      const base = 'https://huggingface.co/' + model.repo + '/resolve/' + model.revision + '/' + variant + '/';
      const size = Object.values(files).reduce((sum, [n]) => sum + n, 0);
      entries.set(id, { id, name: model.name, precision: variant.toUpperCase(), files, base, size, adapter: model.adapter });
    }
  }
  return entries;
}
export const catalog = readCatalog();

function checkedStat(file, directory = false) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat && (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink > 1)) throw Error('Недопустимый путь в каталоге модели.');
  return stat;
}

export function inventory(root, model) {
  const dir = path.join(root, model.id);
  checkedStat(root, true);
  checkedStat(dir, true);
  let bytes = 0, complete = true, present = false;
  for (const [file, [size]] of Object.entries(model.files)) {
    const n = checkedStat(path.join(dir, file))?.size;
    const partial = checkedStat(path.join(dir, file + '.part'));
    const part = partial?.size || 0;
    if (n !== undefined || partial) present = true;
    bytes += (n || 0) + part;
    if (n !== size) complete = false;
  }
  return { id: model.id, name: model.name, precision: model.precision, size: model.size, bytes, complete, present };
}

export async function valid(file, [size, hash], signal) {
  if (checkedStat(file)?.size !== size) return false;
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file, { signal })) digest.update(chunk);
  return digest.digest('hex') === hash;
}

export async function verify(root, model, signal) {
  if (!inventory(root, model).complete) return false;
  for (const [file, spec] of Object.entries(model.files)) {
    if (!await valid(path.join(root, model.id, file), spec, signal)) return false;
  }
  return true;
}

export function run(exe, args, { signal, env = {}, timeout = 1800000, onOutput } = {}) {
  return new Promise((resolve, reject) => {
    const stdio = onOutput ? ['ignore', 'pipe', 'ignore'] : 'ignore';
    const child = spawn(exe, args, { signal, timeout, windowsHide: true, stdio, env: { ...process.env, ...env } });
    if (onOutput) child.stdout.on('data', onOutput);
    let failure;
    child.once('error', e => { failure = e; });
    child.once('close', code => failure ? reject(failure) : resolve(code));
  });
}

export async function transfer(url, file, size, signal, proxy, resume, retries = 2) {
  const exe = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'curl.exe') : '/usr/bin/curl';
  // Apple curl counts redirect responses against this limit, even for 105-byte manifests.
  const args = ['-q', '--http1.1', '--fail', '--silent', '--location', '--proto', '=https', '--proto-redir', '=https',
    '--connect-timeout', '20', '--speed-limit', '128', '--speed-time', '45', '--max-filesize', String(Math.max(size, 65536)),
    '--output', file, ...(resume ? ['--continue-at', '-'] : []), url];
  // Read only the CONNECT response code. A rejected login must not trigger retries.
  let connectCode = '';
  const httpProxy = /^https?:/.test(proxy);
  if (httpProxy) args.push('--write-out', '%{http_connect}');
  const code = await run(exe, args, { signal, env: proxyEnv(proxy),
    onOutput: httpProxy ? chunk => { connectCode += chunk; } : undefined,
  });
  signal?.throwIfAborted();
  if (connectCode === '407') throw Error('Прокси отклонил авторизацию (407). Проверьте логин и пароль.');
  if (proxy && [5, 67, 97].includes(code)) throw Error('Проверьте адрес, логин и пароль прокси.');
  if (resume && (code === 33 || code === 36 || code === 22)) {
    return transfer(url, file, size, signal, proxy, false, retries);
  }
  if (retries > 0 && [5, 6, 7, 16, 18, 22, 28, 35, 52, 55, 56, 92].includes(code)) {
    const n = checkedStat(file)?.size || 0;
    if (n === size) return;
    await sleep((3 - retries) * 1200, undefined, { signal });
    const next = new URL(url);
    next.searchParams.set('download', 'true');
    return transfer(next.href, file, size, signal, proxy, n > 0 && n < size, retries - 1);
  }
  if (code !== 0) throw Error('Ошибка загрузки ' + path.basename(file) + ' (curl ' + code + '). Проверьте сеть и прокси. Доступна докачка.');
}

export async function download(root, model, { proxy, signal, step = () => {}, fetchFile = transfer } = {}) {
  const dir = path.join(root, model.id);
  checkedStat(root, true);
  await mkdir(dir, { recursive: true });
  checkedStat(dir, true);
  for (const [name, spec] of Object.entries(model.files)) {
    signal?.throwIfAborted();
    step(name);
    const file = path.join(dir, name), part = file + '.part';
    const partial = checkedStat(part);
    if (await valid(file, spec, signal)) {
      if (partial) await unlink(part);
      continue;
    }
    const n = partial?.size || 0;
    try {
      if (n !== spec[0]) await fetchFile(model.base + name, part, spec[0], signal, proxy, n > 0 && n < spec[0]);
      if (!await valid(part, spec, signal)) {
        await unlink(part);
        // A saved prefix may itself be corrupt. Retry once from zero.
        if (!n) throw Error('Не совпала SHA-256 файла ' + name + '. Повторите загрузку.');
        await fetchFile(model.base + name, part, spec[0], signal, proxy, false);
        if (!await valid(part, spec, signal)) {
          await unlink(part);
          throw Error('Не совпала SHA-256 файла ' + name + '. Повторите загрузку.');
        }
      }
      await rename(part, file);
    } catch (err) {
      const leftover = checkedStat(part);
      if (leftover && (!leftover.size || leftover.size > spec[0])) await unlink(part);
      throw err;
    }
  }
}

export async function removeModel(root, model) {
  const dir = path.join(root, model.id);
  checkedStat(root, true);
  if (!checkedStat(dir, true)) return;
  for (const file of Object.keys(model.files)) {
    for (const name of [file, file + '.part']) {
      const dest = path.join(dir, name);
      if (checkedStat(dest)) await unlink(dest);
    }
  }
  try { await rmdir(dir); } catch (error) {
    if (error.code !== 'ENOTEMPTY') throw error;
  }
}
