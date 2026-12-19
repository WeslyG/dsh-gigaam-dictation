// Opt-in network check. All downloaded files stay inside the temporary fixture.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHost } from '../index.js';
const root = await mkdtemp(path.join(tmpdir(), 'gigaam-тест-'));
const host = createHost(root);
async function post(action, data = Buffer.alloc(0)) {
  const req = Readable.from([data]);
  req.method = 'POST';
  req.headers = { 'x-gigaam': '1' };
  req.url = '/api/gigaam-dictation/' + action;
  let result;
  await host.handler(req, { setHeader() {}, end(data) { result = JSON.parse(data); } });
  assert.ok(result.ok, JSON.stringify(result.error));
  return result;
}
try {
  const model = 'gigaam-v4-int4';
  await post('settings', Buffer.from(JSON.stringify({ model, threads: 2, idle: 0 })));
  await post('prepare');
  while (host.state().task.state === 'running') await new Promise(resolve => setTimeout(resolve, 500));
  assert.equal(host.state().task.state, 'done', host.state().task.error);
  assert.equal((await post('prepare')).ready, true);
  const { id, engine } = await post('start');
  assert.equal(engine.provider, 'cpu');
  await post('audio?id=' + id, Buffer.alloc(32000));
  const final = await post('stop?id=' + id);
  assert.equal(final.text, '');
  assert.equal(final.audioSeconds, 1);
  await post('remove?id=' + model);
  await post('clear-runtime');
  assert.equal(host.state().runtimeReady, false);
  assert.ok(host.state().models.every(m => !m.present));
  console.log('Download, inference and removal OK', process.platform, process.arch, engine.provider);
} finally {
  await host.close();
  await rm(root, { recursive: true, force: true });
}
