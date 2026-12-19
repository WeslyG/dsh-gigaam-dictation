/** Node-side owner of the tiny Python/ONNX Runtime GigaAM worker. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';

export class GigaamError extends Error {
  constructor(message, code = 'engine_error', status = 500) {
    super(message);
    this.name = 'GigaamError';
    this.code = code;
    this.status = status;
  }
}

export class GigaamEngine {
  constructor(pluginDir, runtime, dir, model, settings, report) {
    this.pluginDir = pluginDir;
    this.python = runtime.python;
    this.deps = runtime.deps;
    this.worker = path.join(pluginDir, 'runtime', 'worker.py');
    this.model = dir;
    this.manifest = model;
    this.provider = settings.provider;
    this.settings = settings;
    this.report = report;
    this.child = null;
    this.decoder = null;
    this.stdoutBuffer = '';
    this.pending = new Map();
    this.nextId = 1;
    this.info = null;
  }

  assertInstalled() {
    const needed = [
      [this.deps, 'библиотеки Python'],
      [this.worker, 'worker.py'],
      [path.join(this.model, 'encoder.onnx'), 'encoder.onnx'],
      [path.join(this.model, 'advance.onnx'), 'advance.onnx'],
      [path.join(this.model, 'config.json'), 'config.json'],
      [path.join(this.model, 'e2e_tokenizer.model'), 'e2e_tokenizer.model'],
      [path.join(this.model, 'mel_filters.npy'), 'mel_filters.npy'],
    ];
    const missing = needed.filter(([file]) => !existsSync(file)).map(([, label]) => label);
    if (missing.length > 0) {
      const error = new GigaamError(`Не найдены файлы движка: ${missing.join(', ')}`, 'not_installed', 503);
      error.missing = missing;
      throw error;
    }
  }

  ensureWorker() {
    this.assertInstalled();
    if (this.child && this.child.exitCode === null && !this.child.killed) return this.child;
    this.killWorker();
    this.info = null;
    this.stdoutBuffer = '';
    this.decoder = new StringDecoder('utf8');
    const child = spawn(
      this.python,
      ['-I', '-B', '-u', this.worker, '--deps', this.deps, '--model', this.model, '--provider', this.provider],
      {
        cwd: this.pluginDir,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
          GIGAAM_NAME: this.manifest.name,
          GIGAAM_PRECISION: this.manifest.precision,
          GIGAAM_CPU_THREADS: String(this.settings.threads),
          GIGAAM_PREVIEW: this.settings.preview,
          OPENBLAS_NUM_THREADS: '1', OMP_NUM_THREADS: '1', MKL_NUM_THREADS: '1',
          PYTHONNOUSERSITE: '1',
          PYTHONDONTWRITEBYTECODE: '1',
        },
      },
    );
    this.child = child;
    child.stdout.on('data', (chunk) => { if (this.child === child) this.onStdout(chunk); });
    child.stderr.resume();
    child.stdin.on('error', () => { /* the exit handler reports the useful error */ });
    child.on('error', (error) => {
      if (this.child !== child) return;
      this.child = null;
      this.info = null;
      this.failPending(new GigaamError(`Не удалось запустить движок GigaAM: ${error.message}`, 'spawn_failed', 503));
    });
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      const reason = signal ? `сигнал ${signal}` : `код ${code}`;
      this.child = null;
      this.info = null;
      this.failPending(new GigaamError(`Движок GIGAAM завершился (${reason}).`, 'engine_exited', 503));
    });
    return child;
  }

  onStdout(chunk) {
    this.stdoutBuffer += this.decoder.write(chunk);
    for (;;) {
      const end = this.stdoutBuffer.indexOf('\n');
      if (end < 0) break;
      const line = this.stdoutBuffer.slice(0, end).trim();
      this.stdoutBuffer = this.stdoutBuffer.slice(end + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch (error) {
        this.report('worker_output_error');
        continue;
      }
      const pending = this.pending.get(message.id);
      if (!pending) continue;
      this.pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.ok === true) {
        pending.resolve(message);
      } else {
        const info = message.error || {};
        pending.reject(new GigaamError(info.message || 'Ошибка движка GIGAAM.', info.code || 'worker_error', 500));
      }
    }
  }

  failPending(error) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    this.pending.clear();
  }

  call(cmd, payload = {}, timeoutMs = 30000) {
    this.ensureWorker();
    const id = this.nextId++;
    const line = JSON.stringify({ id, cmd, ...payload }) + '\n';
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new GigaamError(`Движок GIGAAM не ответил за ${Math.round(timeoutMs / 1000)} с (${cmd}).`, 'engine_timeout', 504));
        this.killWorker();
      }, timeoutMs);
      timer.unref?.();
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.child.stdin.write(line);
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new GigaamError(`Не удалось передать данные движку GIGAAM: ${error.message}`, 'engine_write_failed', 503));
      }
    });
  }

  async warm() {
    const result = await this.call('warm', {}, 180000);
    this.info = result.engine || null;
    return result;
  }

  async start() {
    const result = await this.call('start', {}, 180000);
    this.info = result.engine || null;
    return result;
  }

  async audio(pcmBuffer) {
    return await this.call('audio', { pcm: pcmBuffer.toString('base64'), force: false }, 60000);
  }

  async finish() {
    const result = await this.call('finish', {}, 90000);
    return result;
  }

  async cancel() {
    if (!this.child) return;
    try { await this.call('cancel', {}, 15000); } catch { /* a dead worker already lost the in-memory audio */ }
  }

  killWorker() {
    const child = this.child;
    this.child = null;
    this.info = null;
    this.stdoutBuffer = '';
    if (!child) return;
    this.failPending(new GigaamError('Движок остановлен.', 'stopped', 503));
    try { child.stdin.end(); } catch { /* already closed */ }
    try { child.kill(); } catch { /* already gone */ }
  }

  stop() {
    const child = this.child;
    if (!child) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(() => {
        try { child.kill(); } catch { /* already gone */ }
        this.killWorker();
        resolve();
      }, 2500);
      timer.unref?.();
      child.once('exit', () => {
        if (this.child === child) this.child = null;
        this.info = null;
        done();
      });
      try { child.stdin.write(JSON.stringify({ id: this.nextId++, cmd: 'shutdown' }) + '\n'); child.stdin.end(); } catch { try { child.kill(); } catch { /* ignore */ } }
    });
  }
}
