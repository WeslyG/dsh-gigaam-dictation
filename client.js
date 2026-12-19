window.__ModuleLoader__.load({
  id: 'dsh-gigaam-dictation',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useLayoutEffect, useRef, useState } = React;

    const NS = 'gigaamDictation';
    const ROUTE = '/api/gigaam-dictation';
    const MAX_RECORD_MS = 15 * 60 * 1000;

    const RU = {
      label: 'Диктовка',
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
.gd-trigger { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px; border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; font-weight: 500; line-height: 1; white-space: nowrap; cursor: pointer; }
.gd-trigger:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.gd-trigger:focus-visible, .gd-round:focus-visible, .gd-insert:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.gd-trigger:disabled { opacity: .45; cursor: default; }
.gd-view { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: min(680px, 72vw); height: 32px; }
.gd-round { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; flex: none; }
.gd-round:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.gd-round:disabled, .gd-insert:disabled { opacity: .45; cursor: default; }
.gd-round.gd-stop { color: var(--dsw-alias-state-error-primary); }
.gd-status { display: inline-flex; align-items: center; gap: 6px; flex: none; font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.gd-time { font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.gd-preview { min-width: 0; flex: 1 1 120px; overflow: hidden; font-size: 12px; color: var(--dsw-alias-label-primary); text-overflow: ellipsis; white-space: nowrap; }
.gd-error { min-width: 0; flex: 0 1 auto; max-width: 420px; overflow: hidden; font-size: 12px; color: var(--dsw-alias-state-error-primary); text-overflow: ellipsis; white-space: nowrap; }
.gd-badge { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; opacity: .82; }
.gd-level { display: inline-flex; align-items: center; gap: 2px; width: 24px; height: 18px; flex: none; }
.gd-level span { display: block; width: 2px; height: 16px; border-radius: 1px; background: var(--dsw-alias-brand-primary); transform-origin: center; transition: transform .09s linear; }
.gd-spinner { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; color: var(--dsw-alias-label-secondary); flex: none; }
.gd-spinner svg { display: block; animation: gd-spin .9s linear infinite; }
.gd-insert { height: 26px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 1; white-space: nowrap; cursor: pointer; flex: none; }
.gd-insert:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2); }
.gd-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
@keyframes gd-spin { to { transform: rotate(360deg); } }
@media (max-width: 760px) { .gd-badge { display: none; } .gd-view { max-width: 62vw; } }
@media (max-width: 620px) { .gd-trigger-label { display: none; } .gd-trigger { padding: 0 5px; } }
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

    function IconMic({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('rect', { x: 9, y: 3, width: 6, height: 11, rx: 3 }),
        h('path', { d: 'M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7' }));
    }
    function IconStop({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true },
        h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2.5, fill: 'currentColor' }));
    }
    function IconClose({ size = 15 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M6 6l12 12M18 6L6 18' }));
    }
    function Spinner() {
      return h('span', { className: 'gd-spinner', 'aria-hidden': true },
        h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none' },
          h('circle', { cx: 12, cy: 12, r: 8, stroke: 'currentColor', strokeWidth: 2, opacity: .22 }),
          h('path', { d: 'M12 4a8 8 0 0 1 8 8', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' })));
    }
    function LevelBars({ level }) {
      const weights = [0.45, 0.8, 0.62, 1, 0.52];
      return h('span', { className: 'gd-level', 'aria-hidden': true },
        weights.map((weight, index) => {
          const scale = Math.max(0.16, Math.min(1, 0.16 + level * weight * 1.05));
          return h('span', { key: index, style: { transform: `scaleY(${scale.toFixed(3)})` } });
        }));
    }

    function Settings({ t }) {
      const ru = t('label') === RU.label;
      const tr = (a, b) => ru ? a : b;
      const [snapshot, setSnapshot] = useState(null);
      const [draft, setDraft] = useState(null);
      const [password, setPassword] = useState('');
      const [inputs, setInputs] = useState([]);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [notice, setNotice] = useState('');
      const [confirm, setConfirm] = useState(null);
      const refresh = useCallback(async () => {
        const data = await apiRequest('/status');
        setSnapshot(data);
        setDraft(old => old || data.settings);
      }, []);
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
      const locked = busy || running;
      const sameProxy = draft.proxy === snapshot.settings.proxy && draft.proxyUser === snapshot.settings.proxyUser;
      const hasPassword = sameProxy && snapshot.proxyPasswordSet;
      const changed = !!password || JSON.stringify(snapshot.settings) !== JSON.stringify(draft);
      async function command(action, id = '') {
        setBusy(true); setError(''); setNotice(''); setConfirm(null);
        try {
          const result = await apiRequest('/' + action + '?id=' + encodeURIComponent(id), {
            method: 'POST', ...(action === 'settings' ? { body: JSON.stringify({ ...draft, proxyPassword: password || undefined }) } : {}),
          });
          if (action === 'settings') { setPassword(''); setSnapshot(result); setDraft(result.settings); setNotice(tr('Настройки сохранены', 'Settings saved')); }
          await refresh();
        } catch (e) { setError(humanError(e, t)); }
        finally { setBusy(false); }
      }
      const set = (key, value) => { setDraft({ ...draft, [key]: value }); setNotice(''); setError(''); setConfirm(null); };
      const editProxy = (key, value) => {
        setPassword('');
        setDraft({ ...draft, [key]: value, ...(key === 'proxy' && !value ? { proxyUser: '' } : {}) });
        setNotice(''); setError(''); setConfirm(null);
      };
      const row = (label, control) => h('label', { className: 'gd-row' }, h('span', null, label), control);
      const select = (key, label, values) => row(label, h('select', {
        value: draft[key], disabled: locked, onChange: e => set(key, e.target.value),
      }, values.map(([value, name]) => h('option', { key: value, value }, name))));
      const check = (key, label) => row(label, h('input', {
        type: 'checkbox', checked: draft[key], disabled: locked, onChange: e => set(key, e.target.checked),
      }));
      const number = (key, label, min, max) => row(label, h('input', {
        type: 'number', min, max, value: draft[key], disabled: locked, onChange: e => set(key, e.target.value === '' ? '' : Number(e.target.value)),
      }));
      const btn = (text, onClick, disabled = locked, primary = false) => h('button', {
        type: 'button', onClick, disabled, className: primary ? 'gd-primary' : '',
      }, text);
      const remove = (action, id, label) => confirm === action + id ?
        h('span', { className: 'gd-actions' }, btn(tr('Подтвердить удаление', 'Confirm removal'), () => command(action, id)),
          btn(tr('Оставить', 'Keep'), () => setConfirm(null))) :
        btn(label, () => setConfirm(action + id));
      const title = m => m.name + ' · ' + m.precision;
      const mb = value => (value / 1048576).toFixed(1) + tr(' МиБ', ' MiB');
      const provider = { cpu: 'CPU', cuda: 'NVIDIA CUDA 13', directml: 'DirectML · Windows', coreml: 'Core ML · macOS' };
      const current = snapshot.models.find(m => m.id === snapshot.settings.model);
      return h('div', { className: 'gd-settings' },
        h('style', null, SETTINGS_CSS),
        h('h2', null, t('label') + ' GigaAM'),
        h('p', null, tr('Речь обрабатывается на компьютере с сервером Harness. Записи и расшифровки плагин не сохраняет.',
          'Speech is processed on the computer running the Harness server. The plugin stores no recordings or transcripts.')),
        h('div', { className: 'gd-block' },
          select('model', tr('Модель', 'Model'), snapshot.models.map(m => [m.id, title(m)])),
          select('provider', tr('Устройство', 'Device'), snapshot.providers.map(p => [p, provider[p]])),
          select('microphone', tr('Микрофон', 'Microphone'), [['', tr('Системный', 'System default')],
            ...inputs.map((d, i) => [d.deviceId, d.label || t('label') + ' ' + (i + 1)])]),
          select('preview', tr('Обновление текста', 'Preview'), [
            ['live', tr('Часто', 'Frequent')], ['balanced', tr('Сбалансированно', 'Balanced')],
            ['eco', tr('Экономно', 'Eco')], ['final', tr('Только итог', 'On stop only')]]),
          number('threads', tr('Потоки CPU (1–32)', 'CPU threads (1–32)'), 1, 32),
          check('preload', tr('Прогревать и держать модель в памяти', 'Preload and keep in memory')),
          !draft.preload && number('idle', tr('Выгружать через, с (0 — сразу, −1 — никогда)', 'Unload after seconds (0 now, −1 never)'), -1, 3600),
          check('autoDownload', tr('Скачивать недостающее при запуске диктовки', 'Download missing files on first use')),
          row(tr('Прокси для загрузок', 'Download proxy'), h('input', {
            type: 'url', value: draft.proxy, autoComplete: 'off', placeholder: 'socks5h://127.0.0.1:1080',
            disabled: locked, onChange: e => editProxy('proxy', e.target.value.trim()),
          })),
          h('p', null, tr('HTTP, HTTPS, SOCKS5 или SOCKS5H. Вариант SOCKS5H выполняет DNS-запросы через прокси.',
            'HTTP, HTTPS, SOCKS5 or SOCKS5H. SOCKS5H resolves names through the proxy.')),
          draft.proxy && row(tr('Логин прокси', 'Proxy username'), h('input', {
            type: 'text', autoComplete: 'off', disabled: locked, value: draft.proxyUser, spellCheck: false,
            placeholder: tr('Необязательно', 'Optional'), onChange: e => editProxy('proxyUser', e.target.value),
          })),
          draft.proxy && draft.proxyUser && row(tr('Пароль прокси', 'Proxy password'), h('input', {
            type: 'password', autoComplete: 'new-password', value: password, disabled: locked,
            placeholder: hasPassword ? tr('Уже задан', 'Already set') : tr('Введите пароль', 'Enter password'),
            onChange: e => { setPassword(e.target.value); setNotice(''); setError(''); },
          })),
          draft.proxy && draft.proxyUser && h('p', null, tr('Пароль действует до перезапуска плагина. Чтобы отключить авторизацию, очистите логин и сохраните настройки.',
            'The password is kept until plugin restart. Clear the username and save to disable authentication.')),
          check('debug', tr('Диагностика в памяти', 'In-memory diagnostics'))),
        h('p', null, tr('При нехватке памяти выберите INT4. Для снижения нагрузки используйте «Экономно» или «Только итог». Список микрофонов доступен после выдачи разрешения.',
          'Try INT4 for lower memory use and Eco or On stop only for less CPU work. Devices appear after microphone permission.')),
        draft.provider === 'cuda' && h('p', null, tr('Для CUDA нужны совместимый драйвер NVIDIA и около 2 ГБ дополнительных библиотек.', 'CUDA requires a compatible NVIDIA driver and about 2 GB of extra libraries.')),
        h('div', { className: 'gd-actions' }, btn(tr('Сохранить', 'Save'), () => command('settings'), !changed || locked, true),
          btn(tr('Сбросить изменения', 'Revert changes'), () => { setPassword(''); setDraft(snapshot.settings); setError(''); }, !changed || locked),
          h('span', { role: 'status' }, changed ? tr('Сохраните изменения перед загрузкой.', 'Save changes before downloading.') : notice)),
        error && h('p', { role: 'alert' }, error),
        h('h3', null, tr('Модели на компьютере', 'Local models')),
        h('div', { className: 'gd-block' }, snapshot.models.map(m => h('div', { key: m.id, className: 'gd-row' },
          h('div', null, h('strong', null, title(m)), h('p', null, mb(m.bytes) + ' / ' + mb(m.size)),
            m.complete && h('small', null, tr('Скачано', 'Downloaded'))),
          h('div', { className: 'gd-actions' },
            btn(m.complete ? tr('Исправить', 'Repair') : m.bytes ? tr('Докачать', 'Resume') : tr('Скачать', 'Download'),
              () => command('download', m.id), locked || changed),
            m.complete && btn(tr('Проверить', 'Verify'), () => command('verify', m.id)),
            m.present && remove('remove', m.id, tr('Удалить', 'Delete')))))),
        task.state !== 'idle' && h('div', { className: 'gd-actions', role: 'status' },
          task.state === 'running' ? tr('Подготовка · ', 'Preparing · ') + task.step :
            task.error || tr('Проверка завершена. Файлы готовы.', 'Verified and ready.'),
          running && btn(tr('Приостановить', 'Pause'), () => command('pause', task.id), busy)),
        h('h3', null, tr('Среда распознавания', 'Runtime')),
        h('div', { className: 'gd-actions' },
          provider[snapshot.settings.provider] + ' · ' + (snapshot.runtimeReady ? tr('установлена', 'installed') : tr('не установлена', 'missing')),
          !snapshot.runtimeReady && btn(tr('Подготовить модель и среду', 'Prepare model and runtime'), () => command('download', current.id), locked || changed),
          snapshot.engineLoaded && btn(tr('Освободить память', 'Unload'), () => command('unload')),
          snapshot.runtimeReady && remove('clear-runtime', '', tr('Удалить библиотеки', 'Remove libraries'))),
        snapshot.settings.debug && h('details', { open: true }, h('summary', null, tr('Диагностика · до 80 событий', 'Diagnostics · last 80 events')),
          btn(tr('Обновить', 'Refresh'), () => refresh().catch(() => setError(t('error.bridge')))),
          h('pre', null, JSON.stringify({ engine: snapshot.engine, events: snapshot.diagnostics }, null, 2))));
    }

    const SETTINGS_CSS = `
.gd-settings { width:100%; max-width:780px; margin:0 auto; box-sizing:border-box; padding:16px 20px 36px; font-size:14px; line-height:1.5; color:var(--dsw-alias-label-primary); }
.gd-settings h2 { margin:0; font-size:20px; } .gd-settings h3 { font-size:15px; margin:24px 0 8px; }
.gd-settings p,.gd-settings small { font-size:13px; color:var(--dsw-alias-label-secondary); margin:5px 0 10px; }
.gd-settings .gd-block { padding:0 14px; border:1px solid var(--dsw-alias-border-l1); border-radius:12px; }
.gd-settings .gd-row,.gd-settings .gd-actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.gd-settings .gd-actions { margin:6px 0; }
.gd-settings .gd-row { justify-content:space-between; min-height:34px; padding:9px 0; }
.gd-settings .gd-row+.gd-row { border-top:1px solid var(--dsw-alias-border-l1); }
.gd-settings button,.gd-settings select,.gd-settings input { font:inherit; font-size:13px; color:inherit; background:var(--dsw-alias-bg-layer-2); padding:6px 10px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; max-width:100%; box-sizing:border-box; }
.gd-settings input:is([type=url],[type=text],[type=password]),.gd-settings select { width:230px; }
.gd-settings input[type=checkbox] { accent-color:var(--dsw-alias-brand-primary); width:17px; height:17px; }
.gd-settings button { min-height:32px; line-height:18px; font-weight:500; }
.gd-settings button:not(:disabled) { cursor:pointer; }
.gd-settings button:hover:not(:disabled) { border-color:var(--dsw-alias-brand-primary); }
.gd-settings button.gd-primary {
  color:var(--dsw-alias-label-primary-foreground, #fff);
  background:var(--dsw-alias-button-primary-fill, #284ec4);
  border-color:transparent;
}
.gd-settings button.gd-primary:hover:not(:disabled) {
  background:var(--dsw-alias-button-primary-hover, #203d99);
  border-color:transparent;
}
.gd-settings button:disabled {
  opacity:1;
  color:var(--dsw-alias-label-secondary, #555b65);
  background:var(--dsw-alias-button-primary-dimmed, #e9ecf2);
  border-color:transparent;
  cursor:not-allowed;
}
.gd-settings :is(button, input, select):focus-visible {
  outline:2px solid var(--dsw-alias-state-business-primary, #4176e6);
  outline-offset:2px;
}
.gd-settings .gd-row > :first-child { min-width:0; overflow-wrap:anywhere; }
@media (max-width:540px) {
  .gd-settings { padding-inline:12px; }
  .gd-settings input:is([type=url],[type=text],[type=password]),.gd-settings select { width:100%; }
}
.gd-settings [role=alert] { color:var(--dsw-alias-state-error-primary); }
.gd-settings details { margin-top:16px; } .gd-settings pre { font-size:12px; overflow:auto; max-height:280px; }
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
        if (!s || s.cancelled || runRef.current !== s) return;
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
        if (current.draft.startsWith(s.lastApplied)) {
          const suffix = current.draft.slice(s.lastApplied.length);
          const restored = s.baseDraft + suffix;
          actionsRef.current.setDraft(restored);
          s.lastApplied = restored;
          s.touchedDraft = false;
          inputStateRef.current = Object.assign({}, current, { draft: restored });
          s.liveInsert = false;
          s.conflict = true;
          setLiveInDraft(false);
          return;
        }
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
            setErrorText(tRef.current('empty'));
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
            for (const track of stream.getAudioTracks()) {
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
        h('button', {
          ref: triggerRef,
          type: 'button', className: 'gd-trigger', disabled: locked,
          'aria-label': t('start'), title: t('triggerTitle'),
          onMouseDown: preventFocusSteal,
          onClick: event => {
            keyboardFlowRef.current = event.detail === 0 || document.activeElement === triggerRef.current;
            void startSession();
          },
        }, h(IconMic, { size: 18 }), h('span', { className: 'gd-trigger-label' }, t('label'))),
        h('span', { className: 'gd-sr', role: 'status', 'aria-live': 'polite' }, announcement),
        h('style', null, CSS));

      if (phase === 'idle') return trigger;

      const isBusy = phase === 'starting' || phase === 'finishing' || phase === 'recording';
      const statusText = phase === 'starting' ? t('starting') : phase === 'recording' ? t('recording') : phase === 'finishing' ? t('finishing') : phase === 'ready' ? t('ready') : '';
      const children = [h('style', { key: 'style' }, CSS)];
      children.push(h('button', {
        key: 'cancel', ref: cancelRef, type: 'button', className: 'gd-round',
        'aria-label': t(phase === 'error' ? 'close' : 'cancel'), title: t(phase === 'error' ? 'close' : 'cancel'),
        disabled: false,
        onMouseDown: preventFocusSteal,
        onClick: () => {
          if (phase === 'error') dismissError();
          else if (phase === 'ready') discardPending();
          else cancelActive();
        },
      }, h(IconClose, { size: 15 })));

      if (phase === 'starting' || phase === 'finishing') children.push(h(Spinner, { key: 'spinner' }));
      else if (phase === 'recording') children.push(h(LevelBars, { key: 'level', level }));

      if (statusText) children.push(h('span', { key: 'status', className: 'gd-status', role: 'status', 'aria-live': 'polite' }, statusText));
      if (phase === 'recording' || phase === 'finishing') children.push(h('span', { key: 'time', className: 'gd-time', 'aria-hidden': true }, formatTime(elapsedMs)));

      if (phase === 'error') {
        children.push(h('span', { key: 'error', className: 'gd-error', role: 'alert', title: errorText }, errorText));
        children.push(h('button', {
          key: 'retry', ref: retryRef, type: 'button', className: 'gd-round', 'aria-label': t('retry'), title: t('retry'),
          disabled: locked || !!(runRef.current),
          onMouseDown: preventFocusSteal,
          onClick: event => {
            keyboardFlowRef.current = event.detail === 0 || !isEditableElement(document.activeElement);
            setErrorText('');
            void startSession();
          },
        }, h(IconMic, { size: 17 })));
      } else if (!liveInDraft && preview && (phase === 'recording' || phase === 'finishing' || phase === 'ready')) {
        children.push(h('span', { key: 'preview', className: 'gd-preview', title: preview, 'aria-label': t('preview'), 'aria-live': 'off' }, preview));
      }

      if (phase === 'ready' && pendingText) {
        children.push(h('button', { key: 'insert', ref: insertRef, type: 'button', className: 'gd-insert', disabled: locked, onMouseDown: preventFocusSteal, onClick: insertPending }, t('insert')));
      }

      if (badge && (phase === 'starting' || phase === 'recording' || phase === 'finishing' || phase === 'ready')) {
        children.push(h('span', { key: 'badge', className: 'gd-badge', 'aria-hidden': true }, badge));
      }

      if (phase === 'recording') {
        children.push(h('button', {
          key: 'stop', ref: stopRef, type: 'button', className: 'gd-round gd-stop', 'aria-label': t('stop'), title: t('stop'),
          onMouseDown: preventFocusSteal,
          onClick: () => { void finishSession(runRef.current); },
        }, h(IconStop, { size: 16 })));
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
        ctx.slots.inject('conversation.input.activity', () => ctx.slots.register({
          name: 'conversation.input.activity', locale: NS,
        }, Dictation));
      },
    };
  },
});
