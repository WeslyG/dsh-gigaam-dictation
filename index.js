import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadProxy, nextPassword } from './lib/proxy.js';
import { GigaamEngine, GigaamError } from './lib/engine.js';
import { catalog, inventory, download, verify, removeModel } from './lib/models.js';
import { dataRoot, providers, normalize, readSettings, writeSettings, runtime, install, clearRuntime, cleanStaging } from './lib/runtime.js';

export const inject = ['webServer'];
const ROUTE = '/api/gigaam-dictation';
const pluginDir = path.dirname(fileURLToPath(import.meta.url));
const fail = (message, code = 'bad_request', status = 400) => { throw new GigaamError(message, code, status); };

async function read(req, max) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > max) fail('Превышен размер запроса.', 'too_large', 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function send(res, status, data) {
  if (res.headersSent || res.destroyed) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(data));
}

export function createHost(root = dataRoot, makeEngine = (...args) => new GigaamEngine(...args)) {
  const models = path.join(root, 'models');
  let config = readSettings(root);
  let password = '';
  let engine = null, session = null, timer, guard, pending, closed = false;
  let verified = null;
  const damaged = new Set();
  let task = { state: 'idle' };
  const debug = [];
  const log = (event, fields = {}) => {
    if (!config.debug) return;
    debug.push({ time: new Date().toISOString(), event, ...fields });
    if (debug.length > 80) debug.shift();
  };
  const activeModel = () => catalog.get(config.model);
  const packages = () => runtime(root, config);
  const state = () => ({
    settings: config, proxyPasswordSet: Boolean(password), providers, runtimeReady: packages().ready, task,
    engine: engine?.info ?? null, engineLoaded: !!engine?.info, active: !!session,
    models: [...catalog.values()].map(m => {
      const files = inventory(models, m);
      return { ...files, needsRepair: files.complete && damaged.has(m.id) };
    }),
    diagnostics: config.debug ? debug : [],
  });
  // Order session mutations, including timeouts and shutdown. Never cancel another ID on error.
  let tail = Promise.resolve();
  const serial = fn => {
    const next = tail.then(fn);
    tail = next.catch(() => {});
    return next;
  };
  async function unload() {
    clearTimeout(timer);
    const old = engine;
    engine = null;
    if (old) { await old.stop(); log('unload'); }
  }
  function idle() {
    clearTimeout(timer);
    if (config.idle < 0 || config.preload || session) return;
    timer = setTimeout(() => serial(async () => { if (!session) await unload(); }), config.idle * 1000);
    timer.unref?.();
  }
  async function cancel() {
    clearTimeout(guard);
    if (session) { session = null; await engine?.cancel(); log('cancel'); }
    idle();
  }
  function watch(id) {
    clearTimeout(guard);
    guard = setTimeout(() => serial(async () => {
      if (session?.id === id) { await cancel(); await unload(); }
    }), 20000);
    guard.unref?.();
  }
  // Only a completed integrity check can mark a full download as damaged.
  // A partial download has its own Resume action. I/O failures and aborts
  // leave the last known result alone.
  async function checkModel(model, signal) {
    if (verified === model.id) verified = null;
    const intact = await verify(models, model, signal);
    signal?.throwIfAborted();
    if (intact || !inventory(models, model).complete) damaged.delete(model.id);
    else damaged.add(model.id);
    return intact;
  }
  async function init() {
    if (!engine) {
      if (!packages().ready || !inventory(models, activeModel()).complete) {
        fail('Откройте настройки GigaAM и подготовьте модель.', 'not_installed', 409);
      }
      if (verified !== config.model && !await checkModel(activeModel())) fail('Модель повреждена. Нажмите «Исправить» в настройках диктовки.', 'corrupt', 409);
      verified = null;
      engine = makeEngine(pluginDir, packages(), path.join(models, config.model), activeModel(), config, log);
    }
    return engine;
  }
  async function warm() {
    if (!config.preload || !packages().ready || !inventory(models, activeModel()).complete) return;
    try { await (await init()).warm(); log('warm', engine.info); }
    catch (error) { await unload(); log('warm_error', { code: error.code || 'load' }); }
  }
  const ready = serial(async () => {
    await cleanStaging(root);
    await warm();
  });
  ready.catch(() => log('cleanup_failed'));

  function launch(model, checkOnly = false) {
    if (pending || session) fail('Дождитесь завершения текущей операции.', 'busy', 409);
    const controller = new AbortController();
    const { signal } = controller;
    task = { id: randomUUID(), model: model.id, step: 'SHA-256', state: 'running' };
    const job = task;
    const promise = (async () => {
      if (checkOnly) {
        if (!await checkModel(model, signal)) throw Error('Файлы модели не прошли проверку.');
      } else {
        const proxy = downloadProxy(config, password);
        await download(models, model, { signal, proxy, step: name => { job.step = name; } });
        damaged.delete(model.id);
        job.step = 'Python · ONNX Runtime';
        await install(root, config, signal, proxy);
      }
      signal.throwIfAborted();
      verified = null;
      job.state = 'done';
      log('ready', { model: model.id });
    })().catch(error => {
      job.state = signal.aborted ? 'paused' : 'error';
      job.error = signal.aborted ? 'Загрузка приостановлена.' :
        error.code ? 'Ошибка файлов или сети (' + error.code + ').' : error.message;
      log(job.state, { model: model.id, step: job.step });
    }).finally(() => { pending = null; });
    pending = { controller, promise };
    return job;
  }

  async function command(action, url, body) {
    if (closed) fail('Плагин отключён.', 'closed', 503);
    const id = url.searchParams.get('id');
    if (action === 'pause') {
      if (pending && task.id === id) pending.controller.abort();
      return {};
    }
    if (pending) fail('Идёт подготовка модели.', 'busy', 409);
    if (['settings', 'update-settings', 'prepare', 'download', 'verify', 'remove', 'clear-runtime', 'unload'].includes(action)) {
      if (session) fail('Сначала завершите диктовку.', 'busy', 409);
      if (action === 'settings' || action === 'update-settings') {
        let next, secret;
        try {
          const input = JSON.parse(body.toString());
          // Merge partial edits inside the serial command queue, never from a stale client snapshot.
          if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Проверьте параметры диктовки.');
          const partial = action === 'update-settings';
          if (partial && input.proxyPassword !== undefined && (!input.proxy || !input.proxyUser)) {
            throw Error('Для пароля укажите адрес и логин прокси.');
          }
          next = normalize(partial ? { ...config, ...input } : input);
          secret = nextPassword(config, next, password, input.proxyPassword);
        }
        catch (e) { fail(e instanceof SyntaxError ? 'Некорректный JSON.' : e.message); }
        verified = null;
        const old = config;
        if (JSON.stringify(config) !== JSON.stringify(next)) config = await writeSettings(root, next);
        password = secret;
        if (old !== config) {
          if (!config.debug) debug.length = 0;
          if (['provider','threads','preview','model','preload'].some(k => config[k] !== old[k])) await unload();
          if (!engine) await warm();
          else idle();
        }
        return state();
      }
      if (action === 'unload') { await unload(); return {}; }
      if (action === 'clear-runtime') { await unload(); await clearRuntime(root, config); return {}; }
      const model = action === 'prepare' ? activeModel() : catalog.get(id);
      if (!model) fail('Неизвестная модель.');
      if (action === 'prepare') {
        if (engine?.info) return { ready: true };
        if (packages().ready && await checkModel(model)) {
          verified = config.model;
          return { ready: true };
        }
        if (!config.autoDownload) fail('Автозагрузка выключена. Откройте настройки GigaAM.', 'not_installed', 409);
      }
      if (config.model === model.id && action !== 'verify') await unload();
      if (action === 'remove') {
        verified = null;
        await removeModel(models, model);
        damaged.delete(model.id);
        task = { state: 'idle' };
        return {};
      }
      return { task: launch(model, action === 'verify') };
    }
    if (action === 'start') {
      await cancel();
      clearTimeout(timer);
      try {
        const result = await (await init()).start();
        session = { id: randomUUID(), bytes: 0 };
        watch(session.id);
        log('start', result.engine);
        return { id: session.id, engine: result.engine };
      } catch (error) { await unload(); throw error; }
    }
    if (!session || session.id !== id) fail('Сессия уже завершена.', 'session_expired', 409);
    clearTimeout(guard);
    try {
      if (action === 'cancel') { await cancel(); return {}; }
      if (action === 'stop') {
        const result = await engine.finish();
        session = null;
        idle();
        const event = !result.text && ['no_signal', 'too_quiet', 'unclear'].includes(result.reason)
          ? result.reason : 'finish';
        log(event, { seconds: result.audioSeconds, ms: result.inferenceMs, decodes: result.decodes });
        return result;
      }
      if (action !== 'audio') fail('Неизвестная команда.', 'not_found', 404);
      if (!body.length || body.length % 2) fail('Ожидался PCM16.', 'invalid_audio');
      session.bytes += body.length;
      if (session.bytes > 16 * 60 * 32000) fail('Лимит записи 16 минут.', 'too_long', 413);
      const result = await engine.audio(body);
      watch(id);
      return result;
    } catch (error) { await cancel(); throw error; }
  }

  async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const action = url.pathname.slice(ROUTE.length + 1);
      if (req.method === 'GET' && action === 'status') return send(res, 200, { ok: true, ...state() });
      if (req.method !== 'POST') fail('Ожидался POST.', 'method', 405);
      if (req.headers?.['x-gigaam'] !== '1') fail('Запрос отклонён.', 'request', 403);
      const body = await read(req, action === 'audio' ? 65536 : 4096);
      const result = await serial(() => command(action, url, body));
      send(res, 200, { ok: true, ...result });
    } catch (error) {
      const code = error.code || 'host_error';
      log('error', { code });
      const message = error instanceof GigaamError ? error.message : 'Ошибка GigaAM (' + code + ').';
      send(res, error.status || 500, { ok: false, error: { code, message } });
    }
  }
  return { handler, state, close: () => serial(async () => {
    closed = true;
    password = '';
    pending?.controller.abort();
    await pending?.promise;
    await cancel();
    await unload();
    debug.length = 0;
  }) };
}

export function apply(ctx) {
  ctx.effect(() => {
    const host = createHost();
    const dispose = ctx.webServer.register({ kind: 'prefix', path: ROUTE, auth: 'required', handler: host.handler });
    return async () => { dispose(); await host.close(); };
  }, 'gigaam-dictation');
}
