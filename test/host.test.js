import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { createHost } from '../index.js';
import { catalog, download, inventory, verify, removeModel } from '../lib/models.js';
import { defaults, normalize, writeSettings, readSettings, runtime, cleanStaging } from '../lib/runtime.js';

const content = Buffer.from('test-bytes');
const spec = [content.length, createHash('sha256').update(content).digest('hex')];
const stub = { id: 'fixture', base: 'https://example.invalid/', files: { 'm.onnx': spec }, size: content.length };
async function temp(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gigaam-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('catalog pins both real variants and checksums', () => {
  assert.equal(catalog.get('gigaam-v4-int4').size, 168384711);
  assert.ok(catalog.get('gigaam-v4-fp16').size > 490000000);
});

test('resume a partial, detect same-size corruption, delete only owned files', async t => {
  const root = await temp(t);
  const dir = path.join(root, stub.id);
  const target = path.join(dir, 'm.onnx');
  const fetchFile = async (_, file, bytes, signal, proxy, resume) => {
    assert.equal(proxy, 'http://localhost:3128');
    assert.equal(resume, true);
    const head = await readFile(file);
    await writeFile(file, content.subarray(head.length), { flag: 'a' });
  };
  await assert.rejects(download(root, stub, { fetchFile: async (_, file) => {
    await writeFile(file, content.subarray(0, 3));
    throw Error('interrupted');
  }}), /interrupted/);
  assert.equal(inventory(root, stub).bytes, 3);
  assert.equal(await verify(root, stub), false);
  await download(root, stub, { fetchFile, proxy: 'http://localhost:3128' });
  assert.ok(await verify(root, stub));
  await writeFile(target, Buffer.alloc(content.length));
  assert.equal(await verify(root, stub), false);
  await assert.rejects(download(root, stub, { fetchFile: (_, f) => writeFile(f, 'bad') }), /SHA-256/);
  assert.equal(existsSync(target + '.part'), false);
  await download(root, stub, { fetchFile: (_, f) => writeFile(f, content) });
  assert.ok(await verify(root, stub));
  await writeFile(target + '.part', 'unfinished');
  await writeFile(path.join(dir, 'mine'), 'other');
  await removeModel(root, stub);
  assert.deepEqual(await readdir(dir), ['mine']);
});

test('a complete partial is verified offline and restored without another download', async t => {
  const root = await temp(t);
  const dir = path.join(root, stub.id);
  await mkdir(dir);
  await writeFile(path.join(dir, 'm.onnx.part'), content);
  await download(root, stub, { fetchFile: assert.fail });
  assert.deepEqual(await readdir(dir), ['m.onnx']);
  await removeModel(root, stub);
  assert.equal(existsSync(dir), false);
});

test('settings persist, reject passwords, unsupported devices and invalid paths', async t => {
  const root = await temp(t);
  assert.equal(readSettings(root).debug, false);
  for (const invalid of [{ model: '../' }, { threads: 0 }, { idle: -2 }, { provider: 'bad' },
    { proxy: 'file:///tmp' }, { proxy: 'https://user:secret@host' }, { debug: 1 }]) assert.throws(() => normalize(invalid));
  const expected = await writeSettings(root, { proxy: 'http://localhost:8080', threads: 2 });
  assert.deepEqual(readSettings(root), expected);
  const tmp = runtime(root, defaults).deps + '.install';
  await mkdir(tmp, { recursive: true });
  await writeFile(path.join(tmp, 'interrupted'), 'x');
  await cleanStaging(root);
  assert.equal(existsSync(tmp), false);
  assert.deepEqual(readSettings(root), expected);
});

async function setup(t, final = { text: 'private', audioSeconds: 1 }) {
  const root = await temp(t);
  catalog.set(stub.id, stub);
  await writeSettings(root, { model: stub.id, idle: 0 });
  const deps = runtime(root, defaults).deps;
  for (const name of ['.ready','onnxruntime/__init__.py','numpy/__init__.py','sentencepiece/__init__.py']) {
    const file = path.join(deps, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, '');
  }
  await download(path.join(root, 'models'), stub, { fetchFile: (_, f) => writeFile(f, content) });
  let calls = 0;
  const host = createHost(root, () => ({
    start: async () => ({ engine: { provider: 'cpu' } }), cancel: async () => {},
    audio: async () => ({ text: 'private' }), finish: async () => final,
    stop: async () => { calls++; },
  }));
  t.after(async () => { await host.close(); catalog.delete(stub.id); });
  const request = async (action, id = '', data = Buffer.alloc(2)) => {
    const req = Readable.from([data]);
    req.headers = { 'x-gigaam': '1' };
    req.method = 'POST';
    req.url = '/api/gigaam-dictation/' + action + '?id=' + id;
    let result;
    await host.handler(req, { setHeader() {}, end(body) { result = JSON.parse(body); } });
    return result;
  };
  return { host, request, root, stops: () => calls };
}

async function waitForTask(host) {
  const deadline = Date.now() + 5000;
  while (host.state().task.state === 'running') {
    assert.ok(Date.now() < deadline, 'model task timed out');
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  return host.state().task.state;
}

test('repair follows a failed checksum for one model and clears on recheck, recovery or removal', async t => {
  const { host, request, root } = await setup(t);
  const target = path.join(root, 'models', stub.id, 'm.onnx');
  const damaged = () => host.state().models.filter(m => m.needsRepair).map(m => m.id);
  async function run(action, status, id = stub.id) {
    assert.ok((await request(action, id)).ok);
    assert.equal(await waitForTask(host), status);
  }
  await run('verify', 'done');
  assert.deepEqual(damaged(), []);
  await writeFile(target, Buffer.alloc(content.length));
  assert.deepEqual(damaged(), []);
  await run('verify', 'error');
  assert.deepEqual(damaged(), [stub.id]);
  const other = { ...stub, id: 'fixture-other' };
  catalog.set(other.id, other);
  t.after(() => catalog.delete(other.id));
  await download(path.join(root, 'models'), other, { fetchFile: (_, f) => writeFile(f, content) });
  await run('verify', 'done', other.id);
  assert.deepEqual(damaged(), [stub.id]);
  await writeFile(target, content);
  await run('verify', 'done');
  assert.deepEqual(damaged(), []);
  await writeFile(target, Buffer.alloc(content.length));
  await run('verify', 'error');
  await writeFile(target + '.part', content);
  await run('download', 'done');
  assert.deepEqual(damaged(), []);
  await writeFile(target, Buffer.alloc(content.length));
  assert.equal((await request('start')).error.code, 'corrupt');
  assert.deepEqual(damaged(), [stub.id]);
  assert.ok((await request('remove', stub.id)).ok);
  await download(path.join(root, 'models'), stub, { fetchFile: (_, f) => writeFile(f, content) });
  assert.deepEqual(damaged(), []);
});

test('cancelled checks and proxy failures do not flag a good model for repair', async t => {
  const { host, request } = await setup(t);
  const { task } = await request('verify', stub.id);
  assert.ok((await request('pause', task.id)).ok);
  assert.equal(await waitForTask(host), 'paused');
  assert.ok((await request('update-settings', '', Buffer.from(JSON.stringify({
    proxy:'http://localhost:8888', proxyUser:'fixture',
  })))).ok);
  await request('download', stub.id);
  assert.equal(await waitForTask(host), 'error');
  assert.ok(host.state().models.every(m => !m.needsRepair));
});

test('a delayed cancel or audio chunk from an old ID cannot end the new session', async t => {
  const { host, request, stops } = await setup(t);
  const a = await request('start'), b = await request('start');
  assert.ok(a.ok && b.ok);
  assert.notEqual(a.id, b.id);
  for (const action of ['audio', 'cancel', 'stop']) {
    assert.equal((await request(action, a.id)).error.code, 'session_expired');
    assert.ok(host.state().active);
  }
  assert.equal((await request('remove', stub.id)).error.code, 'busy');
  assert.ok((await request('audio', b.id)).ok);
  assert.ok((await request('stop', b.id)).ok);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.ok(stops() >= 1);
  assert.deepEqual(host.state().diagnostics, []);
});

test('diagnostics are bounded, omit speech and clear when disabled', async t => {
  const { host, request } = await setup(t);
  const save = debug => request('settings', '', Buffer.from(JSON.stringify({ model: stub.id, debug })));
  await save(true);
  const a = await request('start');
  await request('audio', a.id);
  await request('stop', a.id);
  assert.ok(host.state().diagnostics.length);
  assert.ok(!JSON.stringify(host.state()).includes('private'));
  for (let i = 0; i < 90; i++) await request('cancel', 'stale');
  assert.equal(host.state().diagnostics.length, 80);
  await save(false);
  assert.deepEqual(host.state().diagnostics, []);
});

test('the log reports a rejected recording without including any transcription', async t => {
  const { host, request } = await setup(t, {text:'', reason:'too_quiet', preview:'private', audioSeconds:2, decodes:0});
  await request('update-settings', '', Buffer.from('{"debug":true}'));
  const { id } = await request('start');
  assert.equal((await request('stop', id)).reason, 'too_quiet');
  const log = host.state().diagnostics;
  assert.ok(log.some(event => event.event === 'too_quiet' && event.decodes === 0));
  assert.doesNotMatch(JSON.stringify(log), /private/);
});

test('discard stale parts and retry a corrupt saved prefix from zero', async t => {
  const root = await temp(t);
  const dir = path.join(root, stub.id);
  await mkdir(dir);
  const part = path.join(dir, 'm.onnx.part');
  await writeFile(part, 'bad');
  const attempts = [];
  await download(root, stub, { fetchFile: async (_, file, size, signal, proxy, resume) => {
    attempts.push(resume);
    await writeFile(file, resume ? Buffer.alloc(size) : content);
  }});
  assert.deepEqual(attempts, [true, false]);
  await writeFile(part, 'orphan');
  await download(root, stub, { fetchFile: assert.fail });
  assert.equal(existsSync(part), false);
  assert.ok(await verify(root, stub));
});
