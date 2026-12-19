// Opt-in network check. All downloaded files stay inside the temporary fixture.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHost } from '../index.js';
import { runtime } from '../lib/runtime.js';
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
  const { python, deps } = runtime(root, host.state().settings);
  execFileSync(python, ['-I', '-B', 'test/worker_test.py', deps], { stdio: 'inherit', windowsHide: true });
  const { id, engine } = await post('start');
  assert.equal(engine.provider, 'cpu');
  await post('audio?id=' + id, Buffer.alloc(32000));
  const final = await post('stop?id=' + id);
  assert.equal(final.text, '');
  assert.equal(final.audioSeconds, 1);
  assert.equal(final.reason, 'no_signal');
  assert.equal(final.decodes, 0);
  // Exercise both decoder heads on a vowel-like synthetic signal, without
  // shipping any recordings or depending on a particular transcription.
  const signal = Buffer.alloc(32000);
  for (let i = 0; i < 16000; i++) {
    const t = i / 16000;
    const phase = 2 * Math.PI * (150 * t + 36 * t * t);
    const wave = Math.sin(phase) + 0.6 * Math.sin(3 * phase) + 0.4 * Math.sin(6 * phase);
    signal.writeInt16LE(Math.round(3000 * wave * Math.exp(-(((t - 0.4) / 0.15) ** 2))), 2 * i);
  }
  const next = await post('start');
  await post('audio?id=' + next.id, signal);
  assert.equal((await post('stop?id=' + next.id)).decodes, 1);
  await post('remove?id=' + model);
  await post('clear-runtime');
  assert.equal(host.state().runtimeReady, false);
  assert.ok(host.state().models.every(m => !m.present));
  console.log('Download, inference and removal OK', process.platform, process.arch, engine.provider);
} finally {
  await host.close();
  await rm(root, { recursive: true, force: true });
}
