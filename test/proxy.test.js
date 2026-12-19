import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHost } from '../index.js';
import { transfer } from '../lib/models.js';
import { downloadProxy, proxyEnv, nextPassword } from '../lib/proxy.js';
import { normalize, pipLauncher } from '../lib/runtime.js';

const user = 'test@office';
const secret = 'p%40ss:/@ word!?#+';
const config = { proxy: 'socks5h://localhost:1080', proxyUser: user, debug: true };

test('accept HTTP(S) and both SOCKS5 DNS modes, reject embedded credentials and paths', () => {
  for (const [input, expected] of [
    ['HTTP://LOCALHOST:3128/', 'http://localhost:3128'],
    ['https://proxy.local:8443', 'https://proxy.local:8443'],
    ['socks5://localhost', 'socks5://localhost:1080'],
    ['SOCKS5H://[::1]:9050/', 'socks5h://[::1]:9050'],
  ]) assert.equal(normalize({ proxy: input }).proxy, expected);
  for (const proxy of ['socks4://host', 'socks5://host:0', 'https://x:65536', 'http://host/path',
    'socks5://user:pass@host', 'http://user@host', 'http://x?query', 'https://x#fragment',
    'socks5h://x\\y', 'socks5://foo%40host', 'socks5://']) {
    assert.throws(() => normalize({ proxy }), /адрес/);
  }
  for (const proxyUser of ['a:b', 'a\nb', 'я'.repeat(128)]) assert.throws(() => normalize({ ...config, proxyUser }));
  assert.throws(() => normalize({ proxyUser: user }));
  assert.throws(() => nextPassword(config, config, '', 'я'.repeat(128)));
});

test('encode auth once, only in the download environment', async () => {
  assert.deepEqual(proxyEnv(''), {});
  const original = process.env.HTTPS_PROXY;
  for (const scheme of ['http', 'https', 'socks5', 'socks5h']) {
    const proxy = scheme + '://localhost:1234';
    assert.equal(downloadProxy({ proxy }), proxy);
    const endpoint = downloadProxy({ proxy, proxyUser: user }, secret);
    const parsed = new URL(endpoint);
    assert.equal(decodeURIComponent(parsed.username), user);
    assert.equal(decodeURIComponent(parsed.password), secret);
    assert.equal(parsed.hostname, 'localhost');
    assert.equal(parsed.port, '1234');
    const env = proxyEnv(endpoint);
    assert.equal(env.https_proxy, endpoint);
    assert.equal(env.HTTPS_PROXY, endpoint);
    assert.equal(env.NO_PROXY, '');
    if (scheme.startsWith('http')) assert.deepEqual(await pipLauncher('', endpoint), ['-m', 'pip']);
  }
  assert.equal(process.env.HTTPS_PROXY, original);
  assert.throws(() => downloadProxy(config, ''), /пароль/);
});

test('stop immediately on HTTP 407 and preserve any existing partial file', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gigaam-407-'));
  const server = createServer();
  let attempts = 0, receivedAuth = false;
  server.on('connect', (req, socket) => {
    attempts++;
    receivedAuth = req.headers['proxy-authorization'] === 'Basic ' + Buffer.from(user + ':' + secret).toString('base64');
    socket.end('HTTP/1.1 407 Proxy Authentication Required\r\nProxy-Authenticate: Basic realm="test"\r\nContent-Length: 0\r\n\r\n');
  });
  t.after(async () => {
    server.close();
    await rm(root, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const proxy = downloadProxy({ proxy: 'http://127.0.0.1:' + server.address().port, proxyUser: user }, secret);
  const partial = path.join(root, 'file.part');
  await writeFile(partial, 'prefix');
  await assert.rejects(transfer('https://example.invalid/file', partial, 100, undefined, proxy, true), /407/);
  assert.ok(receivedAuth);
  assert.equal(attempts, 1);
  assert.equal(await readFile(partial, 'utf8'), 'prefix');
});

test('session credentials stay out of files, responses and diagnostics, and expire on change or restart', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gigaam-proxy-'));
  let host = createHost(root);
  t.after(async () => {
    await host.close();
    await rm(root, { recursive: true, force: true });
  });
  const check = value => {
    for (const token of [secret, encodeURIComponent(secret)]) assert.ok(!value.includes(token));
  };
  async function post(body, action = 'settings') {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    req.headers = { 'x-gigaam': '1' };
    req.method = 'POST';
    req.url = '/api/gigaam-dictation/' + action;
    let result;
    await host.handler(req, { setHeader() {}, end(text) { check(text); result = JSON.parse(text); } });
    return result;
  }
  const save = () => post({ ...config, proxyPassword: secret });
  assert.equal((await save()).proxyPasswordSet, true);
  assert.equal((await post({ ...config, threads: 1 })).proxyPasswordSet, true);
  const update = patch => post(patch, 'update-settings');
  assert.equal((await update({threads: 3})).settings.proxyUser, user);
  assert.equal((await update({preview: 'eco'})).settings.threads, 3);
  assert.equal((await update({idle: -3})).ok, false);
  assert.equal((await update({proxyPassword: secret})).ok, false);
  assert.equal(host.state().settings.preview, 'eco');
  assert.equal(host.state().proxyPasswordSet, true);
  const bad = await post({ ...config, proxy: 'http://me:' + encodeURIComponent(secret) + '@example.org' });
  assert.equal(bad.ok, false);
  assert.equal(host.state().proxyPasswordSet, true);
  assert.ok(host.state().diagnostics.length);
  check(JSON.stringify(host.state()));
  for (const change of [{ proxy: 'socks5://localhost:1080' }, { proxyUser: 'second' }, { proxyUser: '' }, { proxyPassword: '' }]) {
    assert.equal((await post({ ...config, ...change })).proxyPasswordSet, false);
    assert.equal((await save()).proxyPasswordSet, true);
  }
  const stored = await readFile(path.join(root, 'settings.json'), 'utf8');
  check(stored);
  assert.equal('proxyPassword' in JSON.parse(stored), false);
  await host.close();
  assert.equal(host.state().proxyPasswordSet, false);
  host = createHost(root);
  assert.equal(host.state().settings.proxyUser, user);
  assert.equal(host.state().proxyPasswordSet, false);
  await post({}, 'prepare');
  await new Promise(resolve => setImmediate(resolve));
  assert.match(host.state().task.error, /пароль/);
  assert.deepEqual(await readdir(root), ['settings.json']);
});
