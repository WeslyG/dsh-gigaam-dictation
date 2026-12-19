window.__ModuleLoader__.load({
  id: 'dsh-gigaam-dictation',
  factory(require) {
    const React = require('react');
    const {
      Button, Input, Menu, Modal, SettingsSecretField, SettingsValueField, Switch, Tag, Tooltip,
      IconChevronDownOutlineRegular, IconCloseOutlineRegular, IconLoadingOutlineRegular,
      IconMicrophoneOutlineRegular, IconSettingsOutlineRegular, IconStopFillRegular,
    } = require('@deepseek-ai/dsh-client-ui-primitives/client');
    const h = React.createElement;
    const { useCallback, useEffect, useLayoutEffect, useRef, useState } = React;

    const NS = 'gigaamDictation';
    const ROUTE = '/api/gigaam-dictation';
    const MAX_RECORD_MS = 15 * 60 * 1000;

    const RU = {
      label: 'Диктовка',
      settings: 'Настройки',
      triggerTitle: 'Диктовка — GigaAM, локально',
      start: 'Начать диктовку',
      group: 'Голосовой ввод GigaAM',
      starting: 'Запускаю GigaAM…',
      recording: 'Слушаю…',
      finishing: 'Дописываю…',
      ready: 'Распознано',
      stop: 'Остановить и вставить текст',
      cancel: 'Отменить диктовку',
      close: 'Закрыть',
      retry: 'Повторить диктовку',
      insert: 'Вставить',
      preview: 'Живое превью',
      'announce.done': 'Готово. Текст в поле ввода.',
      'announce.cancelled': 'Диктовка отменена.',
      empty: 'Речь не распознана. Попробуйте ещё раз.',
      'error.no_signal': 'Нет звука. Проверьте, включён ли микрофон.',
      'error.too_quiet': 'Слишком тихо. Попробуйте говорить ближе к микрофону.',
      'error.unclear': 'Не удалось разобрать речь. Повторите в тишине.',
      locked: 'Поле ввода сейчас заблокировано. Вставьте текст, когда оно освободится.',
      'error.mic_permission': 'Нет доступа к микрофону. Разрешите доступ для Harness или браузера в настройках системы и повторите.',
      'error.mic_missing': 'Микрофон не найден. Подключите его и повторите.',
      'error.mic_busy': 'Микрофон занят другим приложением.',
      'error.mic_interrupted': 'Микрофон отключился во время диктовки.',
      'error.mic_unavailable': 'Захват микрофона недоступен в этом окне.',
      'error.bridge': 'Локальный движок диктовки не отвечает. Проверьте, что плагин включён, и повторите.',
      'error.bridge_auth': 'DSH отклонил локальный запрос плагина. Обновите страницу и повторите.',
      'error.generic': 'Не удалось распознать речь.',
    };

    const EN = {
      label: 'Dictation',
      settings: 'Settings',
      triggerTitle: 'Dictation — GigaAM, local',
      start: 'Start dictation',
      group: 'GigaAM voice input',
      starting: 'Starting GigaAM…',
      recording: 'Listening…',
      finishing: 'Finishing…',
      ready: 'Recognized',
      stop: 'Stop and insert text',
      cancel: 'Cancel dictation',
      close: 'Close',
      retry: 'Dictate again',
      insert: 'Insert',
      preview: 'Live preview',
      'announce.done': 'Done. The text is in the composer.',
      'announce.cancelled': 'Dictation cancelled.',
      empty: 'No speech was recognized. Try again.',
      'error.no_signal': 'No sound. Check that your microphone is on.',
      'error.too_quiet': 'Too quiet. Try speaking closer to the microphone.',
      'error.unclear': 'Could not make out the words. Try again in a quieter place.',
      locked: 'The composer is busy. Insert the text when it is editable again.',
      'error.mic_permission': 'Microphone access was denied. Allow microphone access for Harness or your browser in system settings and try again.',
      'error.mic_missing': 'No microphone was found. Connect one and try again.',
      'error.mic_busy': 'The microphone is being used by another application.',
      'error.mic_interrupted': 'The microphone disconnected during dictation.',
      'error.mic_unavailable': 'Microphone capture is not available in this window.',
      'error.bridge': 'The local dictation engine is not responding. Check that the plugin is enabled and try again.',
      'error.bridge_auth': 'DSH rejected the local plugin request. Refresh the page and try again.',
      'error.generic': 'Could not recognize speech.',
    };

    const CSS = `
.gd-root { display: inline-flex; align-items: center; min-width: 0; max-width: 100%; flex: none; }
.gd-root .gd-trigger { flex:none; width:28px; padding:0; }
.gd-view { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: min(680px, 72vw); height: 32px; }
.gd-view .gd-round { flex:none; width:28px; padding:0; }
.gd-status { display: inline-flex; align-items: center; gap: 6px; flex: none; font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.gd-time { font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.gd-preview { min-width: 0; flex: 1 1 120px; overflow: hidden; font-size: 12px; color: var(--dsw-alias-label-primary); text-overflow: ellipsis; white-space: nowrap; }
.gd-error { min-width: 0; flex: 0 1 auto; max-width: 420px; overflow: hidden; font-size: 12px; color: var(--dsw-alias-state-error-primary); text-overflow: ellipsis; white-space: nowrap; }
.gd-badge { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; opacity: .82; }
.gd-level { display: inline-flex; align-items: center; gap: 2px; width: 24px; height: 18px; flex: none; }
.gd-level span { display: block; width: 2px; height: 16px; border-radius: 1px; background: var(--dsw-alias-brand-primary); transform-origin: center; transition: transform .09s linear; }
.gd-spinner { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; color: var(--dsw-alias-label-secondary); flex: none; }
.gd-spinner svg { display: block; animation: gd-spin .9s linear infinite; }
.gd-view .gd-insert { flex:none; }
.gd-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@keyframes gd-spin { to { transform: rotate(360deg); } }
@media (max-width: 760px) { .gd-badge { display: none; } .gd-view { max-width: 62vw; } }
@media (prefers-reduced-motion: reduce) { .gd-spinner svg { animation: none; } .gd-level span { transition: none; } }
`;

    class UiError extends Error {
      constructor(code, message) { super(message || code); this.name = 'UiError'; this.code = code; }
    }
    class ApiError extends Error {
      constructor(message, code, status) { super(message); this.name = 'ApiError'; this.code = code || 'api_error'; this.status = status; }
    }
    function isAbort(error) { return error && (error.name === 'AbortError' || error.code === 20); }

    function mapMicError(error) {
      if (error instanceof UiError) return error;
      const name = error && error.name;
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return new UiError('mic_permission');
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return new UiError('mic_missing');
      if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return new UiError('mic_busy');
      return new UiError('mic_unavailable');
    }

    function humanError(error, t) {
      if (error instanceof UiError) return t(`error.${error.code}`);
      if (isAbort(error)) return t('error.generic');
      if (error instanceof ApiError) return error.message || t('error.generic');
      if (error && error.message) return error.message;
      return t('error.generic');
    }

    function formatTime(ms) {
      const total = Math.max(0, Math.floor(ms / 1000));
      return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
    }

    function formatBadge(engine) {
      return [engine.model, engine.precision, engine.provider.toUpperCase()].join(' · ');
    }

    function spaced(text, before, after) {
      if (!text) return '';
      const left = before && !/[\s([«“—/-]$/u.test(before) && !/^[,.:;!?…)\]»]/u.test(text);
      const right = after && !/^[\s.,:;!?…)\]»/-]/u.test(after);
      return (left ? ' ' : '') + text + (right ? ' ' : '');
    }

    function insert(actions, current, text, span) {
      if (!current) return false;
      return actions.insertText(spaced(text, current.draft.slice(0, span.start), current.draft.slice(span.end)), span);
    }

    function isEditableElement(element) {
      if (!element) return false;
      if (element.isContentEditable) return true;
      const tag = element.tagName;
      if (tag === 'TEXTAREA') return true;
      return tag === 'INPUT' && !/^(?:button|checkbox|radio|submit|reset|file|hidden)$/i.test(element.type || '');
    }

    /** Restore keyboard focus to the composer editor after a successful dictation. */
    function focusComposerEditor(trigger) {
      if (!trigger) return false;
      let node = trigger.parentElement;
      for (let depth = 0; node && depth < 7; depth++, node = node.parentElement) {
        let candidates;
        try { candidates = node.querySelectorAll('[contenteditable="true"], textarea, [role="textbox"]'); }
        catch (error) { return false; }
        for (const candidate of candidates) {
          if (candidate === trigger || candidate.contains(trigger)) continue;
          try { candidate.focus({ preventScroll: true }); } catch (error) { try { candidate.focus(); } catch (ignored) { continue; } }
          if (isEditableElement(document.activeElement)) return true;
        }
      }
      return false;
    }

    function preventFocusSteal(event) { event.preventDefault(); }

    async function apiRequest(path, init) {
      let response;
      try {
        response = await fetch(ROUTE + path, { credentials: 'same-origin', ...init, headers: { 'X-GigaAM': '1', ...init?.headers } });
      } catch (error) {
        if (isAbort(error)) throw error;
        throw new UiError('bridge');
      }
      let data = null;
      let text = '';
      try { text = await response.text(); } catch (error) { if (isAbort(error)) throw error; }
      try { data = text ? JSON.parse(text) : null; } catch (error) { data = null; }
      if (!response.ok || !data || data.ok === false) {
        if (data && data.error && data.error.message) {
          throw new ApiError(data.error.message, data.error.code, response.status);
        }
        if (response.status === 401 || response.status === 403 || response.status === 503) throw new UiError('bridge_auth');
        if (!data) throw new UiError('bridge');
        throw new ApiError(`HTTP ${response.status}`, 'http_error', response.status);
      }
      return data;
    }

    function apiStart(signal) { return apiRequest('/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal }); }
    function apiAudio(id, pcm, signal) {
      return apiRequest('/audio?id=' + encodeURIComponent(id), { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: pcm, signal });
    }
    function apiStop(id, signal) { return apiRequest('/stop?id=' + encodeURIComponent(id), { method: 'POST', signal }); }
    function apiCancel(id) { void apiRequest('/cancel?id=' + encodeURIComponent(id), { method: 'POST' }).catch(() => {}); }

    function Spinner() {
      return h('span', { className: 'gd-spinner', 'aria-hidden': true }, h(IconLoadingOutlineRegular, { size: 18 }));
    }
    function LevelBars({ level }) {
      const weights = [0.45, 0.8, 0.62, 1, 0.52];
      return h('span', { className: 'gd-level', 'aria-hidden': true },
        weights.map((weight, index) => {
          const scale = Math.max(0.16, Math.min(1, 0.16 + level * weight * 1.05));
          return h('span', { key: index, style: { transform: `scaleY(${scale.toFixed(3)})` } });
        }));
    }

    function Choice({ label, options, value, disabled, onChange, missing }) {
      const [open, setOpen] = useState(false);
      const trigger = useRef(null);
      const shown = open && !disabled;
      const selected = options.find(([id]) => id === value)?.[1] ?? missing;
      const close = useCallback(() => setOpen(false), []);
      return h(Menu, {
        open: shown, onClose: close, portal: true, autoFocus: true, minWidthFromAnchor: true,
        selectedId: value, items: options.map(([id, text]) => ({ id, label: text })),
        onSelect(id) {
          close();
          trigger.current?.focus({ preventScroll: true });
          if (id !== value) onChange(id);
        },
        anchor: h(Button, {
          ref: trigger, size: 'sm', disabled, 'aria-haspopup': 'menu', 'aria-expanded': shown,
          'aria-label': label + ' · ' + selected, onClick: () => setOpen(!shown),
        }, h('span', { className: 'gd-choice', title: selected }, selected), h(IconChevronDownOutlineRegular, { size: 14 })),
      });
    }

    function group(title, ...children) {
      return h('section', { className: 'gd-group', 'aria-label': title },
        h('h3', null, title), h('div', { className: 'gd-card' }, ...children));
    }

    function row(label, control, hint, key, issue) {
      return h('div', { key, className: 'gd-row' },
        h('div', { className: 'gd-copy' }, label, hint && h('p', { className: 'gd-hint' }, hint), issue), control);
    }

    // Settings may unmount just before another section opens or dictation starts.
    // Both need to observe the last write, including any trailing text edit.
    let settingsTail = Promise.resolve();
    function createAutosave(onState, onResult) {
      const edits = new Map();
      function publish() {
        const errors = {};
        let saving = false;
        for (const [key, entry] of edits) {
          if (entry.error) errors[key] = entry.error;
          else saving = true;
        }
        onState({ saving, errors });
      }
      function send(key, entry) {
        clearTimeout(entry.timer);
        entry.timer = null;
        settingsTail = settingsTail.then(async () => {
          if (edits.get(key) !== entry) return;
          try {
            const result = await apiRequest('/update-settings', {
              method: 'POST', body: JSON.stringify(entry.patch), keepalive: true,
            });
            if (edits.get(key) === entry) {
              edits.delete(key);
              onResult(result, key);
            }
          } catch (error) {
            entry.error = error;
          }
          publish();
        });
      }
      function edit(key, patch, delayed = false) {
        clearTimeout(edits.get(key)?.timer);
        if (patch === null) edits.delete(key);
        else {
          const entry = { patch };
          edits.set(key, entry);
          if (delayed) entry.timer = setTimeout(() => send(key, entry), 450);
          else send(key, entry);
        }
        publish();
      }
      function flush() {
        for (const [key, entry] of edits) {
          if (entry.timer != null) send(key, entry);
        }
        return settingsTail.then(() => edits.size === 0);
      }
      return { edit, flush, retry(key) { edit(key, edits.get(key).patch); } };
    }

    // Describe only technical metadata. Never render raw worker responses or speech.
    function Journal({ snapshot, tr, refreshButton }) {
      const names = {
        start: tr('Диктовка началась', 'Dictation started'),
        finish: tr('Диктовка завершена', 'Dictation finished'),
        no_signal: tr('Микрофон не передал звук', 'No audio from the microphone'),
        too_quiet: tr('Звук слишком тихий', 'Audio too quiet'),
        unclear: tr('Не удалось разобрать речь', 'No clear speech detected'),
        cancel: tr('Диктовка отменена', 'Dictation cancelled'),
        ready: tr('Файлы модели проверены', 'Model files verified'),
        paused: tr('Загрузка приостановлена', 'Download paused'),
        warm: tr('Модель загружена в память', 'Model loaded'),
        unload: tr('Память освобождена', 'Model unloaded'),
        warm_error: tr('Не удалось загрузить модель', 'Could not load model'),
        worker_output_error: tr('Не удалось прочитать ответ движка', 'Could not read engine response'),
        cleanup_failed: tr('Не удалось очистить временные файлы', 'Temporary file cleanup failed'),
      };
      const problems = {
        busy: tr('Дождитесь завершения текущей операции', 'Wait for the current operation to finish'),
        not_installed: tr('Подготовьте модель и среду распознавания', 'Prepare the model and runtime'),
        corrupt: tr('Проверьте и восстановите модель', 'Verify and repair the model'),
        engine_timeout: tr('Движок не ответил вовремя', 'Engine timed out'),
        engine_load_failed: tr('Модель не загрузилась. Проверьте файлы или выберите CPU', 'Check model files or try CPU'),
        provider_missing: tr('Ускоритель недоступен. Выберите CPU', 'Accelerator unavailable. Try CPU'),
        session_expired: tr('Запись уже завершена', 'Recording already ended'),
        bad_request: tr('Проверьте введённые параметры', 'Check your settings'),
      };
      const ms = value => Math.round(value) + tr(' мс', ' ms');
      function describe(event) {
        const title = names[event.event] || problems[event.code] ||
          (event.step ? tr('Ошибка подготовки файлов', 'File preparation failed') : tr('Ошибка диктовки', 'Dictation error'));
        const details = [];
        if (event.provider) details.push(event.provider.toUpperCase());
        if (event.step) details.push(event.step);
        if (event.code) details.push(event.code);
        if (Number.isFinite(event.seconds)) details.push(event.seconds.toFixed(1) + tr(' с записи', ' s recorded'));
        if (Number.isFinite(event.ms) && event.decodes !== 0) details.push(tr('последний фрагмент за ', 'last segment in ') + ms(event.ms));
        return [title, ...details].join(' · ');
      }
      const { engine, diagnostics } = snapshot;
      return h('div', { className: 'gd-events' },
        h('div', { className: 'gd-actions' },
          engine && h(Tag, { tone: 'neutral' }, formatBadge(engine)), refreshButton),
        engine && h('p', { className: 'gd-hint' },
          tr('Загрузка модели ', 'Model load ') + ms(engine.loadMs) + tr(', прогрев ', ', warm-up ') + ms(engine.warmupMs)),
        diagnostics.length ? h('ol', { 'aria-label': tr('Последние события', 'Recent events') },
          [...diagnostics].reverse().map((event, i) => h('li', { key: event.time + '-' + i },
            h('time', { dateTime: event.time }, new Date(event.time).toLocaleTimeString([], { hour12: false })),
            h('span', null, describe(event))))) :
          h('p', { className: 'gd-hint' }, tr('Событий пока нет. Попробуйте продиктовать фразу и вернитесь сюда.',
            'No events yet. Dictate a phrase and return here.')),
        h('p', { className: 'gd-hint' }, tr('Последние 80 событий хранятся в оперативной памяти. Выключите журнал или перезапустите плагин, чтобы очистить его.',
          'The last 80 events stay in memory. Turn the log off or restart the plugin to clear it.')));
    }

    function PluginSettingsAction({ subject, t }) {
      const [open, setOpen] = useState(false);
      if (subject.kind !== 'bundle' || subject.pkg.name !== 'dsh-gigaam-dictation' || !subject.pkg.enabled) return null;
      return h(React.Fragment, null,
        h(Button, {
          variant: 'outline', size: 'sm', type: 'button', 'aria-haspopup': 'dialog',
          icon: h(IconSettingsOutlineRegular, { size: 13 }), onClick: () => setOpen(true),
        }, t('settings')),
        open && h(Modal, {
          open, onClose: () => setOpen(false), closeLabel: t('close'), title: t('label') + ' GigaAM',
          className: 'gd-settings-dialog', contentClassName: 'gd-settings-content',
        },
          h('style', null, `
.gd-settings-dialog[role=dialog] { width:min(640px,100%); max-height:100%; }
.gd-settings-dialog .gd-settings-content { min-height:0; }
.gd-settings-content > :has(> .gd-settings) { overflow-y:auto; overscroll-behavior:contain; }
`),
          h(Settings, { t, showTitle: false })));
    }

    function Settings({ t, showTitle = true }) {
      const ru = t('label') === RU.label;
      const tr = (a, b) => ru ? a : b;
      const [snapshot, setSnapshot] = useState(null);
      const [draft, setDraft] = useState(null);
      const [password, setPassword] = useState('');
      const [inputs, setInputs] = useState([]);
      const [busy, setBusy] = useState('');
      const [error, setError] = useState('');
      const [writes, setWrites] = useState({ saving: false, errors: {} });
      const [confirm, setConfirm] = useState(null);
      const saver = useRef(null);
      if (!saver.current) {
        saver.current = createAutosave(setWrites, (result, key) => {
          setSnapshot(result);
          if (key === 'proxy' && document.activeElement?.id !== 'gd-proxy-password') setPassword('');
        });
      }
      const autosave = saver.current;
      const refresh = useCallback(async () => {
        const barrier = settingsTail;
        await barrier;
        const data = await apiRequest('/status');
        if (barrier !== settingsTail) return;
        setSnapshot(data);
        setDraft(old => old || data.settings);
      }, []);
      useLayoutEffect(() => {
        const flush = () => { void autosave.flush(); };
        window.addEventListener('pagehide', flush);
        return () => { window.removeEventListener('pagehide', flush); flush(); };
      }, [autosave]);
      useEffect(() => {
        refresh().catch(e => setError(humanError(e, t)));
        navigator.mediaDevices?.enumerateDevices?.().then(devices => {
          setInputs(devices.filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default'));
        }).catch(() => {});
      }, [refresh]);
      const running = snapshot?.task.state === 'running';
      useEffect(() => {
        if (!running) return;
        const timer = setInterval(() => refresh().catch(() => setError(t('error.bridge'))), 850);
        return () => clearInterval(timer);
      }, [running, refresh]);
      if (!snapshot || !draft) return h('p', { role: 'status' }, error || tr('Загрузка…', 'Loading…'));
      const task = snapshot.task;
      const locked = !!busy || running;
      const valid = (n, min, max) => Number.isInteger(n) && min <= n && n <= max;
      const invalid = !valid(draft.threads, 1, 32) || !valid(draft.idle, -1, 3600);
      const inError = Object.keys(writes.errors).length > 0;
      const blocked = locked || invalid || inError;
      const hasPassword = !writes.errors.proxy && draft.proxyUser === snapshot.settings.proxyUser && !!snapshot.proxyPasswordSet;
      async function command(action, id = '') {
        setBusy(action); setError(''); setConfirm(null);
        try {
          if (action !== 'pause' && !await autosave.flush()) return;
          await apiRequest('/' + action + '?id=' + encodeURIComponent(id), { method: 'POST' });
          await refresh();
        } catch (e) { setError(humanError(e, t)); }
        finally { setBusy(''); }
      }
      const set = (key, value) => {
        const next = { ...draft, [key]: value };
        setError(''); setConfirm(null);
        if (key === 'proxy' || key === 'proxyUser') {
          setPassword('');
          if (!next.proxy) next.proxyUser = '';
          autosave.edit('proxy', { proxy: next.proxy, proxyUser: next.proxyUser }, true);
        } else if (key === 'threads' || key === 'idle') {
          const ok = key === 'threads' ? valid(value, 1, 32) : valid(value, -1, 3600);
          autosave.edit(key, ok ? { [key]: value } : null, true);
        } else {
          if (key === 'preload' && value && !valid(draft.idle, -1, 3600)) next.idle = snapshot.settings.idle;
          autosave.edit(key, { [key]: value });
        }
        setDraft(next);
      };
      function changePassword(value) {
        setPassword(value); setError(''); setConfirm(null);
        // Bind a password to its exact proxy even if another client edits settings.
        autosave.edit('proxy', { proxy: draft.proxy, proxyUser: draft.proxyUser, proxyPassword: value }, true);
      }
      function saveIssue(key) {
        const issue = writes.errors[key];
        return issue && h('div', { className: 'gd-actions gd-save-error', role: 'alert' },
          tr('Не сохранено. ', 'Not saved. ') + humanError(issue, t),
          h(Button, { size: 'sm', variant: 'outline', disabled: locked, onClick: () => autosave.retry(key) },
            tr('Повторить', 'Retry')));
      }
      const field = (key, label, control, hint) => row(label, control, hint, undefined, saveIssue(key));
      const select = (key, label, options, hint) => field(key, label, h(Choice, {
        label, options, value: draft[key], disabled: locked, onChange: value => set(key, value),
        missing: tr('Недоступен', 'Unavailable'),
      }), hint);
      const toggle = (key, label, hint) => field(key, label, h(Switch, {
        label, checked: draft[key], disabled: locked, onChange: value => set(key, value),
      }), hint);
      const number = (key, label, min, max, hint) => {
        const bad = !valid(draft[key], min, max);
        return field(key, label, h(Input, {
          type: 'number', min, max, step: 1, disabled: locked, value: draft[key], className: 'gd-number',
          'aria-label': label, 'aria-invalid': bad, 'aria-describedby': 'gd-' + key,
          onChange: e => set(key, e.target.value === '' ? '' : Number(e.target.value)),
        }), h('span', { id: 'gd-' + key, className: bad ? 'gd-invalid' : undefined },
          bad ? tr('Введите целое число от ' + min + ' до ' + max, 'Enter an integer from ' + min + ' to ' + max) : hint));
      };
      const proxyField = (key, label, hint, placeholder) => h(SettingsValueField, {
        id: 'gd-' + key, label, hint, placeholder, text: draft[key], disabled: locked,
        onEdit: value => set(key, key === 'proxy' ? value.trim() : value),
        overridden: false, invalid: false, overriddenLabel: '', resetLabel: '', invalidLabel: '', onReset: () => set(key, ''),
      });
      const btn = (text, onClick, disabled = locked, variant = 'outline') =>
        h(Button, { variant, size: 'sm', disabled, onClick }, text);
      const actions = (...children) => h('div', { className: 'gd-actions' }, ...children);
      const remove = (action, id, label) => confirm === action + id ?
        actions(btn(tr('Подтвердить удаление', 'Confirm removal'), () => command(action, id)),
          btn(tr('Оставить', 'Keep'), () => setConfirm(null), locked, 'ghost')) :
        btn(label, () => setConfirm(action + id), blocked, 'ghost');
      const title = m => m.name + ' · ' + m.precision;
      const mb = value => (value / 1048576).toFixed(1) + tr(' МиБ', ' MiB');
      const provider = { cpu: 'CPU', cuda: 'NVIDIA CUDA 13', directml: 'DirectML · Windows', coreml: 'Core ML · macOS' };
      const current = snapshot.models.find(m => m.id === draft.model);
      const recognition = group(tr('Распознавание', 'Recognition'),
        select('model', tr('Модель', 'Model'), snapshot.models.map(m => [m.id, title(m)]),
          tr('INT4 занимает меньше памяти.', 'INT4 uses less memory.')),
        select('provider', tr('Устройство', 'Device'), snapshot.providers.map(p => [p, provider[p]]),
          draft.provider === 'cuda' && tr('Для CUDA нужен драйвер NVIDIA и ещё около 2 ГБ на диске.', 'CUDA needs an NVIDIA driver and about 2 GB of additional disk space.')),
        select('microphone', tr('Микрофон', 'Microphone'), [['', tr('Системный', 'System default')],
          ...inputs.map((d, i) => [d.deviceId, d.label || tr('Микрофон ', 'Microphone ') + (i + 1)])],
          !inputs.length && tr('Дайте доступ к микрофону, чтобы выбрать вход.', 'Allow microphone access to choose an input.')),
        select('preview', tr('Обновление текста', 'Preview'), [
          ['live', tr('Часто', 'Frequent')], ['balanced', tr('Сбалансированно', 'Balanced')],
          ['eco', tr('Экономно', 'Eco')], ['final', tr('Только итог', 'On stop only')]],
          tr('«Экономно» и «Только итог» снижают нагрузку на процессор.', 'Eco and On stop only reduce CPU use.')));
      const resources = group(tr('Производительность', 'Performance'),
        number('threads', tr('Потоки CPU', 'CPU threads'), 1, 32, tr('От 1 до 32', '1 to 32')),
        toggle('preload', tr('Прогревать и держать модель в памяти', 'Preload and keep in memory')),
        !draft.preload && number('idle', tr('Выгрузка после простоя, с', 'Unload after idle time (seconds)'), -1, 3600,
          tr('0 — сразу после записи, −1 — никогда.', '0 for immediate unloading, −1 to keep loaded.')));
      const downloads = group(tr('Загрузка файлов', 'Downloads'),
        toggle('autoDownload', tr('Скачивать недостающее при запуске диктовки', 'Download missing files on first use')),
        proxyField('proxy', tr('Прокси для загрузок', 'Download proxy'),
          tr('HTTP, HTTPS, SOCKS5 или SOCKS5H. В режиме SOCKS5H имена сайтов определяет прокси.',
            'HTTP, HTTPS, SOCKS5 or SOCKS5H. SOCKS5H resolves names through the proxy.'), 'socks5h://127.0.0.1:1080'),
        draft.proxy && proxyField('proxyUser', tr('Логин прокси', 'Proxy username'), undefined, tr('Необязательно', 'Optional')),
        draft.proxy && draft.proxyUser && h(SettingsSecretField, {
          id: 'gd-proxy-password', label: tr('Пароль прокси', 'Proxy password'), configured: hasPassword,
          stateLabel: hasPassword ? tr('Задан', 'Set') : tr('Не задан', 'Not set'),
          text: password, disabled: locked, onEdit: changePassword,
          hint: tr('Пароль действует до перезапуска плагина. Чтобы отключить авторизацию, очистите логин.',
            'The password lasts until plugin restart. Clear the username to disable authentication.'),
        }), saveIssue('proxy'));
      const diagnostics = group(tr('Поиск неполадок', 'Troubleshooting'),
        toggle('debug', tr('Показывать журнал работы', 'Show activity log'),
          tr('Если диктовка тормозит или не запускается, включите журнал и повторите действие. Здесь появятся время загрузки и ошибки. Звук и текст в журнал не попадают.',
            'If dictation is slow or fails, enable the log and try again. It shows load times and errors. Audio and transcripts are excluded.')),
        snapshot.settings.debug && draft.debug && h(Journal, { snapshot, tr,
          refreshButton: btn(tr('Обновить', 'Refresh'), () => refresh().catch(() => setError(t('error.bridge')))),
        }));
      const models = group(tr('Модели на компьютере', 'Local models'),
        ...snapshot.models.map(m => row(
          actions(title(m), m.complete && (m.needsRepair
            ? h(Tag, { tone: 'warning' }, tr('Повреждена', 'Damaged'))
            : h(Tag, { tone: 'success' }, tr('Скачано', 'Downloaded')))),
          actions(
            (!m.complete || m.needsRepair) && btn(
              m.complete ? tr('Исправить', 'Repair') : m.bytes ? tr('Докачать', 'Resume') : tr('Скачать', 'Download'),
              () => command('download', m.id), blocked),
            m.complete && btn(tr('Проверить', 'Verify'), () => command('verify', m.id)),
            m.present && remove('remove', m.id, tr('Удалить', 'Delete'))),
          mb(m.bytes) + ' / ' + mb(m.size), m.id)));
      const environment = group(tr('Среда распознавания', 'Runtime'),
        row(actions(provider[snapshot.settings.provider],
          h(Tag, { tone: snapshot.runtimeReady ? 'success' : 'neutral' },
            snapshot.runtimeReady ? tr('Установлена', 'Installed') : tr('Не установлена', 'Not installed'))),
        actions(
          !snapshot.runtimeReady && btn(tr('Подготовить модель и среду', 'Prepare model and runtime'),
            () => command('download', current.id), blocked),
          snapshot.engineLoaded && btn(tr('Освободить память', 'Unload'), () => command('unload')),
          snapshot.runtimeReady && remove('clear-runtime', '', tr('Удалить библиотеки', 'Remove libraries')))));
      return h('div', {
        className: 'gd-settings',
        onBlur: e => {
          if (e.target.tagName !== 'INPUT') return;
          const secret = e.target.id === 'gd-proxy-password';
          void autosave.flush().then(saved => {
            if (saved && secret && document.activeElement?.id !== 'gd-proxy-password') setPassword('');
          });
        },
        onKeyDown: e => {
          if (e.target.tagName === 'INPUT' && e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault(); e.target.blur();
          }
        },
      },
        h('style', null, SETTINGS_CSS),
        h('header', null, showTitle && h('h2', null, t('label') + ' GigaAM'),
          h('p', { className: 'gd-hint' }, tr('GigaAM распознаёт русскую и английскую речь без переключения языка. Звук обрабатывается на компьютере с сервером Harness.',
            'GigaAM recognizes Russian and English without switching languages. Audio is processed on the computer running the Harness server.'))),
        h('div', { className: 'gd-save-state', role: 'status' },
          inError || invalid ? tr('Проверьте отмеченные поля.', 'Check the highlighted fields.') :
            writes.saving ? tr('Сохраняю изменения…', 'Saving changes…') :
              tr('Изменения сохраняются автоматически.', 'Changes are saved automatically.')),
        recognition, resources, downloads, diagnostics,
        error && h('div', { role: 'alert' }, error),
        models,
        task.state !== 'idle' && h('div', { className: 'gd-actions', role: task.state === 'error' ? 'alert' : 'status' },
          running ? tr('Подготовка · ', 'Preparing · ') + task.step :
            task.error || tr('Проверка завершена. Файлы готовы.', 'Verified and ready.'),
          running && btn(tr('Приостановить', 'Pause'), () => command('pause', task.id), !!busy)),
        environment);
    }

    // Harness owns all control styling. Only the section layout is local.
    const SETTINGS_CSS = `
.gd-settings,.gd-settings .gd-group { display:flex; flex-direction:column; min-width:0; gap:28px; }
.gd-settings { width:100%; padding:8px 0; font-size:13px; line-height:1.5; color:var(--dsw-alias-label-primary); }
.gd-settings h2,.gd-settings h3 { margin:0; font-weight:500; }
.gd-settings h2 { font-size:18px; line-height:28px; }
.gd-settings h3 { font-size:13px; line-height:22px; }
.gd-settings .gd-group { gap:10px; container-type:inline-size; }
.gd-settings .gd-card { min-width:0; padding:0 16px; border:.5px solid var(--dsw-alias-settings-card-stroke); border-radius:var(--dsw-radius-xl); background:var(--dsw-alias-settings-card-fill); }
.gd-settings .gd-row,.gd-settings .gd-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; min-width:0; }
.gd-settings .gd-row { justify-content:space-between; }
.gd-settings .gd-row { padding:12px 0; min-height:28px; }
.gd-settings .gd-row:not(:last-child) { border-bottom:.5px solid var(--dsw-alias-border-l2); }
.gd-settings .gd-copy { flex:1 1 174px; min-width:0; overflow-wrap:anywhere; }
.gd-settings .gd-hint { color:var(--dsw-alias-label-secondary); font-size:12px; margin:4px 0 0; }
.gd-settings .gd-save-state { color:var(--dsw-alias-label-secondary); font-size:12px; margin-top:-20px; }
.gd-settings .gd-save-error { padding:8px 0; }
.gd-settings .gd-choice { max-width:min(216px,55cqi); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.gd-settings .gd-number { width:88px; }
@container (max-width:380px) {
  .gd-settings .gd-row:has(.gd-choice) .gd-copy { flex-basis:100%; }
  .gd-settings .gd-choice { max-width:calc(100cqi - 80px); }
}
.gd-settings [role=alert],.gd-settings .gd-invalid { color:var(--dsw-alias-label-error); }
.gd-settings .gd-events { padding:12px 0; }
.gd-settings .gd-events ol { margin:10px 0; padding:0; max-height:220px; overflow:auto; font-size:12px; }
.gd-settings .gd-events li { display:flex; gap:10px; padding:4px 0; overflow-wrap:anywhere; }
.gd-settings .gd-events time { flex:none; color:var(--dsw-alias-label-secondary); font-variant-numeric:tabular-nums; }
`;

    function Dictation(props) {
      const { sessionId, inputActions, locked, onActiveChange, useInput, t } = props;
      const [phase, setPhase] = useState('idle');
      const [preview, setPreview] = useState('');
      const [errorText, setErrorText] = useState('');
      const [pendingText, setPendingText] = useState('');
      const [level, setLevel] = useState(0);
      const [elapsedMs, setElapsedMs] = useState(0);
      const [badge, setBadge] = useState('');
      const [liveInDraft, setLiveInDraft] = useState(false);
      const [announcement, setAnnouncement] = useState('');

      const phaseRef = useRef('idle');
      const runRef = useRef(null);
      const triggerRef = useRef(null);
      const cancelRef = useRef(null);
      const stopRef = useRef(null);
      const retryRef = useRef(null);
      const insertRef = useRef(null);
      const keyboardFlowRef = useRef(false);
      const lastOutcomeRef = useRef('');
      const previousPhaseRef = useRef('idle');
      const actionsRef = useRef(inputActions);
      const lockedRef = useRef(locked);
      const tRef = useRef(t);
      const activeChangeRef = useRef(onActiveChange);
      const inputState = useInput(state => state);
      const inputStateRef = useRef(inputState);
      actionsRef.current = inputActions;
      lockedRef.current = locked;
      tRef.current = t;
      activeChangeRef.current = onActiveChange;
      inputStateRef.current = inputState;

      const setPhaseBoth = useCallback(value => { phaseRef.current = value; setPhase(value); }, []);
      const clearTimers = s => {
        if (s.clockId) clearInterval(s.clockId);
        if (s.autoStopId) clearTimeout(s.autoStopId);
        s.clockId = null;
        s.autoStopId = null;
      };

      const releaseCapture = s => {
        const processor = s.processor, source = s.source, gain = s.gain, context = s.audioCtx, stream = s.stream;
        s.processor = null; s.source = null; s.gain = null; s.audioCtx = null; s.stream = null;
        if (processor) {
          processor.onaudioprocess = null;
          try { processor.disconnect(); } catch (error) { /* already disconnected */ }
        }
        if (source) { try { source.disconnect(); } catch (error) { /* already disconnected */ } }
        if (gain) { try { gain.disconnect(); } catch (error) { /* already disconnected */ } }
        if (stream) { for (const track of stream.getTracks()) { try { track.stop(); } catch (error) { /* already stopped */ } } }
        if (context && context.state !== 'closed') {
          try { const closing = context.close(); if (closing && closing.catch) closing.catch(() => {}); } catch (error) { /* already closing */ }
        }
      };

      const revertProvisional = s => {
        if (!s || !s.touchedDraft) return;
        s.touchedDraft = false;
        const state = inputStateRef.current;
        if (!state || state.phase !== 'plain' || state.occurrences.length) return;
        try {
          if (state.draft === s.lastApplied) {
            actionsRef.current.setDraft(s.baseDraft);
            s.lastApplied = s.baseDraft;
            inputStateRef.current = Object.assign({}, state, { draft: s.baseDraft });
          } else if (state.draft.startsWith(s.lastApplied)) {
            const suffix = state.draft.slice(s.lastApplied.length);
            const restored = s.baseDraft + suffix;
            actionsRef.current.setDraft(restored);
            s.lastApplied = restored;
            inputStateRef.current = Object.assign({}, state, { draft: restored });
          }
        } catch (error) { /* the session may have gone away while the promise was in flight */ }
      };

      const finishSuccess = s => {
        clearTimers(s);
        releaseCapture(s);
        if (runRef.current === s) runRef.current = null;
        s.cancelled = true;
        s.failed = false;
        lastOutcomeRef.current = 'success';
        setAnnouncement(tRef.current('announce.done'));
        setPendingText('');
        setPreview('');
        setErrorText('');
        setLiveInDraft(false);
        setLevel(0);
        setElapsedMs(0);
        setPhaseBoth('idle');
      };

      const applyPreview = (s, data) => {
        if (!s || s.cancelled || s.stopping || runRef.current !== s) return;
        const text = typeof data.text === 'string' ? data.text : '';
        s.preview = text;
        setPreview(text);
        if (!s.liveInsert || s.conflict) return;
        const current = inputStateRef.current;
        if (!current) return;
        if (lockedRef.current || current.phase !== 'plain' || current.occurrences.length) {
          s.conflict = true; setLiveInDraft(false); return;
        }
        if (current.draft === s.lastApplied) {
          const next = s.before + spaced(text, s.before, s.after) + s.after;
          if (next !== s.lastApplied) {
            actionsRef.current.setDraft(next);
            s.lastApplied = next;
            s.touchedDraft = true;
            inputStateRef.current = Object.assign({}, current, { draft: next });
          }
          return;
        }
        // The user edited the draft while dictating. Stop writing immediately and try to
        // remove only our provisional text, keeping anything the user typed afterwards.
        revertProvisional(s);
        s.conflict = true;
        setLiveInDraft(false);
      };

      const kickPump = s => {
        if (!s || s.pumping || s.pumpPromise || s.cancelled || s.failed || !s.id) return;
        if (s.queue.length === 0) return;
        s.pumping = true;
        s.pumpPromise = (async () => {
          try {
            while (s.queue.length > 0 && !s.cancelled && !s.failed) {
              const pcm = s.queue.shift();
              const data = await apiAudio(s.id, pcm, s.abort.signal);
              if (s.cancelled || s.failed) return;
              applyPreview(s, data);
            }
          } catch (error) {
            if (isAbort(error) && s.cancelled) return;
            failSession(s, error);
          } finally {
            s.pumping = false;
            s.pumpPromise = null;
            if (s.queue.length > 0 && !s.cancelled && !s.failed) kickPump(s);
          }
        })();
      };

      const drainQueue = async s => {
        while (!s.cancelled && !s.failed) {
          if (s.queue.length === 0 && !s.pumping) break;
          if (!s.pumping && s.queue.length > 0) kickPump(s);
          if (s.pumpPromise) await s.pumpPromise;
          else if (s.queue.length === 0) break;
        }
      };

      const abandonSession = (s, updateUi) => {
        if (!s) return;
        s.cancelled = true;
        if (s.preparing) void apiRequest("/pause?id=" + s.preparing, { method: "POST" }).catch(() => {});
        clearTimers(s);
        try { s.abort.abort(); } catch (error) { /* already aborted */ }
        releaseCapture(s);
        const id = s.id;
        s.id = null;
        if (id) apiCancel(id);
        revertProvisional(s);
        if (runRef.current === s) runRef.current = null;
        if (updateUi) {
          lastOutcomeRef.current = 'cancelled';
          setAnnouncement(tRef.current('announce.cancelled'));
          setPendingText('');
          setPreview('');
          setErrorText('');
          setLiveInDraft(false);
          setLevel(0);
          setElapsedMs(0);
          setPhaseBoth('idle');
        }
      };

      function failSession(s, error) {
        if (!s || s.cancelled || s.failed) return;
        s.failed = true;
        lastOutcomeRef.current = 'error';
        setAnnouncement('');
        clearTimers(s);
        releaseCapture(s);
        const id = s.id;
        s.id = null;
        if (id) apiCancel(id);
        revertProvisional(s);
        if (runRef.current === s) runRef.current = null;
        setPendingText('');
        setPreview('');
        setLiveInDraft(false);
        setLevel(0);
        setElapsedMs(0);
        setErrorText(humanError(error, tRef.current));
        setPhaseBoth('error');
      }

      const startSession = useCallback(async () => {
        if (lockedRef.current) return;
        if (phaseRef.current !== 'idle' && phaseRef.current !== 'error') return;
        if (runRef.current) return;
        const state = inputStateRef.current;
        if (!state) return;
        const span = actionsRef.current.captureInsertion();
        const base = state.draft;
        // Replace the whole draft for each preview, which is only safe (and keeps the
        // caret useful) for a plain draft with the caret at its end. Mid-draft or
        // structured drafts get the same live caption in the toolbar and an insert at Stop.
        const canLive = state.phase === 'plain' && state.occurrences.length === 0
          && span.start === base.length && span.end === base.length;
        const s = {
          sessionId, span,
          id: null,
          baseDraft: base,
          before: base.slice(0, span.start),
          after: base.slice(span.end),
          lastApplied: base,
          liveInsert: canLive,
          touchedDraft: false,
          conflict: false,
          preview: '',
          queue: [],
          pumping: false,
          pumpPromise: null,
          cancelled: false,
          failed: false,
          stopping: false,
          abort: new AbortController(),
          stream: null, source: null, processor: null, gain: null, audioCtx: null,
          clockId: null, autoStopId: null, startedAt: 0,
          levelEma: 0,
        };
        runRef.current = s;
        lastOutcomeRef.current = '';
        setAnnouncement('');
        setErrorText('');
        setPendingText('');
        setPreview('');
        setLevel(0);
        setElapsedMs(0);
        setBadge('');
        setLiveInDraft(canLive);
        setPhaseBoth('starting');

        try {
          const signal = s.abort.signal;
          await settingsTail;
          signal.throwIfAborted();
          const init = await apiRequest("/prepare", { method: "POST", signal });
          if (!init.ready) {
            s.preparing = init.task.id;
            for (;;) {
              await new Promise(resolve => setTimeout(resolve, 700));
              if (s.cancelled) return;
              const progress = await apiRequest("/status", { signal });
              if (progress.task.id !== s.preparing || progress.task.state !== "running") {
                s.preparing = null;
                if (progress.task.id !== init.task.id || progress.task.state !== "done") throw new Error(progress.task.error || tRef.current("error.generic"));
                break;
              }
              const m = progress.models.find(x => x.id === progress.task.model);
              setBadge(progress.task.step + " · " + Math.min(100, Math.floor(100 * m.bytes / m.size)) + "%");
            }
          }
          if (s.cancelled) return;
          const settings = (await apiRequest("/status", { signal })).settings;
          s.microphone = settings.microphone;
          const info = await apiStart(signal);
          s.id = info.id;
          if (s.cancelled || s.failed) { apiCancel(info.id); return; }
          await openCapture(s);
          if (s.cancelled || s.failed || runRef.current !== s) {
            releaseCapture(s);
            if (s.id) { const id = s.id; s.id = null; apiCancel(id); }
            return;
          }
          s.startedAt = Date.now();
          setBadge(formatBadge(info.engine, info.gpu));
          setPhaseBoth('recording');
          s.clockId = setInterval(() => {
            if (s.cancelled || runRef.current !== s || !s.startedAt) return;
            const elapsed = Date.now() - s.startedAt;
            setElapsedMs(elapsed);
            if (elapsed >= MAX_RECORD_MS) void finishSession(s);
          }, 250);
          s.autoStopId = setTimeout(() => { void finishSession(s); }, MAX_RECORD_MS);
          kickPump(s);
        } catch (error) {
          if (s.cancelled) return;
          s.failed = true;
          clearTimers(s);
          releaseCapture(s);
          if (s.id) { const id = s.id; s.id = null; apiCancel(id); }
          if (runRef.current === s) runRef.current = null;
          lastOutcomeRef.current = 'error';
          setAnnouncement('');
          setPendingText('');
          setPreview('');
          setLiveInDraft(false);
          setLevel(0);
          setElapsedMs(0);
          setErrorText(humanError(error, tRef.current));
          setPhaseBoth('error');
        }
      }, [sessionId, setPhaseBoth]);

      async function finishSession(s) {
        if (!s || s.cancelled || s.failed || s.stopping) return;
        s.stopping = true;
        clearTimers(s);
        releaseCapture(s);
        setLevel(0);
        setPhaseBoth('finishing');
        try {
          await drainQueue(s);
          if (s.cancelled || s.failed || runRef.current !== s) return;
          if (!s.id) throw new UiError('bridge');
          const result = await apiStop(s.id, s.abort.signal);
          s.id = null;
          if (s.cancelled || runRef.current !== s) return;
          const text = typeof result.text === 'string' ? result.text.trim() : '';
          if (!text) {
            revertProvisional(s);
            if (runRef.current === s) runRef.current = null;
            s.cancelled = true;
            lastOutcomeRef.current = 'empty';
            setAnnouncement('');
            setPendingText('');
            setPreview('');
            setLiveInDraft(false);
            setLevel(0);
            setElapsedMs(0);
            const reason = ['no_signal', 'too_quiet', 'unclear'].includes(result.reason) ? 'error.' + result.reason : 'empty';
            setErrorText(tRef.current(reason));
            setPhaseBoth('error');
            return;
          }
          const current = inputStateRef.current;
          const live = !lockedRef.current && current?.phase === 'plain' && !current.occurrences.length && s.liveInsert && !s.conflict && current && current.draft === s.lastApplied;
          if (live) {
            const next = s.before + spaced(text, s.before, s.after) + s.after;
            if (next !== s.lastApplied) {
              actionsRef.current.setDraft(next);
              s.lastApplied = next;
              inputStateRef.current = Object.assign({}, current, { draft: next });
            }
            s.touchedDraft = false;
            finishSuccess(s);
            return;
          }
          if (!s.touchedDraft && !s.conflict && !lockedRef.current && current?.draft === s.baseDraft) {
            const inserted = insert(actionsRef.current, current, text, s.span);
            if (inserted) { finishSuccess(s); return; }
          }
          // A manual edit can arrive after the last preview, just before Stop.
          revertProvisional(s);
          if (runRef.current === s) runRef.current = null;
          s.cancelled = true;
          lastOutcomeRef.current = 'pending';
          setAnnouncement('');
          setPendingText(text);
          setPreview(text);
          setLiveInDraft(false);
          setLevel(0);
          setPhaseBoth('ready');
        } catch (error) {
          if (s.cancelled) return;
          failSession(s, error);
        }
      }

      function openCapture(s) {
        return (async () => {
          const media = navigator.mediaDevices;
          if (!media || typeof media.getUserMedia !== 'function' || typeof window.AudioContext === 'undefined') {
            throw new UiError('mic_unavailable');
          }
          let stream;
          try {
            stream = await media.getUserMedia({ audio: { ...(s.microphone ? { deviceId: { exact: s.microphone } } : {}), echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false });
          } catch (error) { throw mapMicError(error); }
          if (s.cancelled || s.failed) {
            for (const track of stream.getTracks()) track.stop();
            throw new UiError('mic_interrupted');
          }
          s.stream = stream;
          let context;
          try {
            const tracks = stream.getAudioTracks().filter(track => track.readyState === 'live');
            if (!tracks.length) throw new UiError('mic_missing');
            try { context = new window.AudioContext({ sampleRate: 16000, latencyHint: 'interactive' }); }
            catch (sampleRateError) { context = new window.AudioContext({ latencyHint: 'interactive' }); }
            s.audioCtx = context;
            if (context.state === 'suspended') await context.resume();
            if (s.cancelled || s.failed) throw new UiError('mic_interrupted');
            const source = context.createMediaStreamSource(stream);
            const processor = context.createScriptProcessor(4096, 1, 1);
            const gain = context.createGain();
            gain.gain.value = 0;
            source.connect(processor);
            processor.connect(gain);
            gain.connect(context.destination);
            s.source = source; s.processor = processor; s.gain = gain;

            const ratio = context.sampleRate / 16000;
            let carry = new Float32Array(0);
            let nextPos = 0;
            const resample = input => {
              const merged = new Float32Array(carry.length + input.length);
              merged.set(carry); merged.set(input, carry.length);
              const output = [];
              let pos = nextPos;
              while (pos + 1 < merged.length) {
                const index = Math.floor(pos);
                const fraction = pos - index;
                output.push(merged[index] * (1 - fraction) + merged[index + 1] * fraction);
                pos += ratio;
              }
              const drop = Math.min(merged.length - 1, Math.floor(pos));
              carry = merged.slice(drop);
              nextPos = pos - drop;
              return output;
            };

            processor.onaudioprocess = event => {
              if (s.cancelled || s.failed || s.stopping) return;
              const input = event.inputBuffer.getChannelData(0);
              let sum = 0;
              for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
              const rms = Math.sqrt(sum / Math.max(1, input.length));
              s.levelEma = s.levelEma * 0.6 + Math.min(1, rms * 10) * 0.4;
              setLevel(s.levelEma);
              const samples = Math.abs(ratio - 1) < 0.0001 ? input : resample(input);
              const pcm = new Int16Array(samples.length);
              for (let i = 0; i < samples.length; i++) {
                const value = Math.max(-1, Math.min(1, samples[i]));
                pcm[i] = Math.round(value < 0 ? value * 32768 : value * 32767);
              }
              if (pcm.length === 0) return;
              if (s.queue.length >= 120) { failSession(s, new UiError('bridge')); return; }
              s.queue.push(pcm.buffer);
              kickPump(s);
            };
            for (const track of tracks) {
              if (track.readyState !== 'live') throw new UiError('mic_interrupted');
              track.addEventListener('ended', () => {
                if (!s.cancelled && !s.failed && !s.stopping) failSession(s, new UiError('mic_interrupted'));
              }, { once: true });
            }
          } catch (error) {
            releaseCapture(s);
            if (error instanceof UiError) throw error;
            throw mapMicError(error);
          }
        })();
      }

      const cancelActive = useCallback(() => {
        const s = runRef.current;
        if (!s) return;
        abandonSession(s, true);
      }, [setPhaseBoth]);

      const insertPending = useCallback(() => {
        const text = pendingText;
        if (!text || lockedRef.current) return;
        if (insert(actionsRef.current, inputStateRef.current, text, actionsRef.current.captureInsertion())) {
          lastOutcomeRef.current = 'success';
          setAnnouncement(tRef.current('announce.done'));
          setPendingText('');
          setPreview('');
          setErrorText('');
          setPhaseBoth('idle');
        }
      }, [pendingText, setPhaseBoth]);

      const discardPending = useCallback(() => {
        lastOutcomeRef.current = 'cancelled';
        setAnnouncement(tRef.current('announce.cancelled'));
        setPendingText('');
        setPreview('');
        setErrorText('');
        setPhaseBoth('idle');
      }, [setPhaseBoth]);

      const dismissError = useCallback(() => {
        if (phaseRef.current === 'error') lastOutcomeRef.current = 'cancelled';
        setAnnouncement('');
        setErrorText('');
        setPhaseBoth('idle');
      }, [setPhaseBoth]);

      useLayoutEffect(() => {
        const active = phase !== 'idle';
        activeChangeRef.current(active);
        return () => { activeChangeRef.current(false); };
      }, [phase]);

      useLayoutEffect(() => {
        const previous = previousPhaseRef.current;
        previousPhaseRef.current = phase;
        if (previous === phase) return;
        const editorHasFocus = isEditableElement(document.activeElement);
        if (phase === 'idle') {
          if (previous === 'idle') return;
          // Mouse users keep focus in the editor thanks to preventFocusSteal.
          // Only keyboard activation reaches this branch, where the focused control
          // was just unmounted. Restore it to the editor after success, otherwise to
          // the dictation trigger so the next Tab order is predictable.
          if (!editorHasFocus) {
            const restored = lastOutcomeRef.current === 'success'
              ? focusComposerEditor(triggerRef.current)
              : false;
            if (!restored) {
              try { triggerRef.current?.focus({ preventScroll: true }); } catch (error) { triggerRef.current?.focus(); }
            }
          }
          keyboardFlowRef.current = false;
          return;
        }
        if (keyboardFlowRef.current && !editorHasFocus) {
          let target = null;
          if (phase === 'recording') target = stopRef.current;
          else if (phase === 'starting' || phase === 'finishing') target = cancelRef.current;
          else if (phase === 'error') target = retryRef.current || cancelRef.current;
          else if (phase === 'ready') target = insertRef.current && !insertRef.current.disabled ? insertRef.current : cancelRef.current;
          if (target) {
            try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
          }
        }
      }, [phase]);

      useEffect(() => {
        if (locked && runRef.current && (phaseRef.current === 'starting' || phaseRef.current === 'recording')) {
          cancelActive();
        }
      }, [locked, cancelActive]);

      useEffect(() => {
        const onVisibility = () => { if (document.hidden && runRef.current) cancelActive(); };
        const onKeyDown = event => {
          if (event.key !== 'Escape') return;
          const hasActive = !!runRef.current;
          const dismissible = !hasActive && (phaseRef.current === 'error' || phaseRef.current === 'ready');
          if (!hasActive && !dismissible) return;
          event.preventDefault();
          event.stopPropagation();
          if (hasActive) { cancelActive(); return; }
          if (phaseRef.current === 'error') { dismissError(); return; }
          discardPending();
        };
        document.addEventListener('visibilitychange', onVisibility);
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          document.removeEventListener('visibilitychange', onVisibility);
          document.removeEventListener('keydown', onKeyDown, true);
        };
      }, [cancelActive, discardPending, dismissError]);

      useEffect(() => {
        const s = runRef.current;
        if (s && s.sessionId !== sessionId) { s.touchedDraft = false; cancelActive(); }
        else if (!s && phaseRef.current === 'ready') discardPending();
      }, [sessionId, cancelActive]);

      useEffect(() => () => {
        const s = runRef.current;
        if (s) abandonSession(s, false);
      }, []);

      const trigger = h('span', { className: 'gd-root' },
        h(Tooltip, { label: t('triggerTitle'), side: 'top', portal: true, disabled: locked },
          h('span', { className: 'gd-root' },
            h(Button, {
              ref: triggerRef, size: 'sm', className: 'gd-trigger', disabled: locked,
              'aria-label': t('start'), onMouseDown: preventFocusSteal,
              onClick: event => {
                keyboardFlowRef.current = event.detail === 0 || document.activeElement === triggerRef.current;
                void startSession();
              },
            }, h(IconMicrophoneOutlineRegular, { size: 18 })))),
        h('span', { className: 'gd-sr', role: 'status', 'aria-live': 'polite' }, announcement),
        h('style', null, CSS));

      if (phase === 'idle') return trigger;

      const isBusy = phase === 'starting' || phase === 'finishing' || phase === 'recording';
      const statusText = phase === 'starting' ? t('starting') : phase === 'recording' ? t('recording') : phase === 'finishing' ? t('finishing') : phase === 'ready' ? t('ready') : '';
      const children = [h('style', { key: 'style' }, CSS)];
      children.push(h(Button, { size: 'sm',
        key: 'cancel', ref: cancelRef, type: 'button', className: 'gd-round',
        'aria-label': t(phase === 'error' ? 'close' : 'cancel'), title: t(phase === 'error' ? 'close' : 'cancel'),
        disabled: false,
        onMouseDown: preventFocusSteal,
        onClick: () => {
          if (phase === 'error') dismissError();
          else if (phase === 'ready') discardPending();
          else cancelActive();
        },
      }, h(IconCloseOutlineRegular, { size: 15 })));

      if (phase === 'starting' || phase === 'finishing') children.push(h(Spinner, { key: 'spinner' }));
      else if (phase === 'recording') children.push(h(LevelBars, { key: 'level', level }));

      if (statusText) children.push(h('span', { key: 'status', className: 'gd-status', role: 'status', 'aria-live': 'polite' }, statusText));
      if (phase === 'recording' || phase === 'finishing') children.push(h('span', { key: 'time', className: 'gd-time', 'aria-hidden': true }, formatTime(elapsedMs)));

      if (phase === 'error') {
        children.push(h('span', { key: 'error', className: 'gd-error', role: 'alert', title: errorText }, errorText));
        children.push(h(Button, { size: 'sm',
          key: 'retry', ref: retryRef, type: 'button', className: 'gd-round', 'aria-label': t('retry'), title: t('retry'),
          disabled: locked || !!(runRef.current),
          onMouseDown: preventFocusSteal,
          onClick: event => {
            keyboardFlowRef.current = event.detail === 0 || !isEditableElement(document.activeElement);
            setErrorText('');
            void startSession();
          },
        }, h(IconMicrophoneOutlineRegular, { size: 17 })));
      } else if (!liveInDraft && preview && (phase === 'recording' || phase === 'finishing' || phase === 'ready')) {
        children.push(h('span', { key: 'preview', className: 'gd-preview', title: preview, 'aria-label': t('preview'), 'aria-live': 'off' }, preview));
      }

      if (phase === 'ready' && pendingText) {
        children.push(h(Button, { size: 'sm', key: 'insert', ref: insertRef, type: 'button', className: 'gd-insert', disabled: locked, onMouseDown: preventFocusSteal, onClick: insertPending }, t('insert')));
      }

      if (badge && (phase === 'starting' || phase === 'recording' || phase === 'finishing' || phase === 'ready')) {
        children.push(h('span', { key: 'badge', className: 'gd-badge', 'aria-hidden': true }, badge));
      }

      if (phase === 'recording') {
        children.push(h(Button, { size: 'sm',
          key: 'stop', ref: stopRef, type: 'button', className: 'gd-round', 'aria-label': t('stop'), title: t('stop'),
          onMouseDown: preventFocusSteal,
          onClick: () => { void finishSession(runRef.current); },
        }, h(IconStopFillRegular, { size: 16 })));
      }

      children.push(h('span', { key: 'announce', className: 'gd-sr', role: 'status', 'aria-live': 'polite' }, announcement));
      return h('div', { className: 'gd-view', role: 'group', 'aria-label': t('group'), 'data-gd-phase': phase }, children);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { ru: RU, en: EN }), 'gigaam-dictation: dictionaries');
        const localize = ctx.locale.bind(NS);
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'gigaam-dictation', label: () => localize('label') + ' GigaAM', order: 48, locale: NS,
        }, Settings));
        ctx.slots.inject('plugins.detail.actions', () => ctx.slots.register({
          name: 'plugins.detail.actions', id: 'gigaam-dictation.settings', locale: NS,
        }, PluginSettingsAction));
        ctx.slots.inject('conversation.input.activity', () => ctx.slots.register({
          name: 'conversation.input.activity', locale: NS,
        }, Dictation));
      },
    };
  },
});
