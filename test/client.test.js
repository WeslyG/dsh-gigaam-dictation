import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const next=()=>new Promise(resolve=>setImmediate(resolve));
let settings,detailAction,render,processor,stored=[],i=0,part='Привет',final='Привет.';
let settingsRequest, onLeave, reason, tracks;
const React={
  createElement:(type,props,...c)=>({type,props,c:c.flat()}),
  useLayoutEffect(effect){if (settingsRequest && !onLeave) onLeave = effect();},useEffect(){},useCallback:f=>f,
  useRef(x){return stored[i++]??={current:x}},
  useState(x){const n=i++;return [stored[n]??=x,x=>{stored[n]=typeof x==='function'?x(stored[n]):x}]}
};
const primitives = Object.fromEntries([
  'SettingsForm','SettingsValueField','SettingsSecretField','Button','Input','Menu','Switch','Tag','Tooltip','Modal','IconSettingsOutlineRegular',
  'IconChevronDownOutlineRegular','IconCloseOutlineRegular','IconLoadingOutlineRegular','IconMicrophoneOutlineRegular','IconStopFillRegular',
].map(name=>[name, Symbol(name)]));
const requireClient = name => {
  if (name === 'react') return React;
  assert.equal(name, '@deepseek-ai/dsh-client-ui-primitives/client');
  return primitives;
};
function find(node, predicate) {
  if (!node || typeof node !== 'object') return;
  if (predicate(node)) return node;
  for(const child of node.c || []) {
    const match = find(child,predicate);
    if (match) return match;
  }
}
const dummy={connect(){},disconnect(){},gain:{value:1},getTracks(){return tracks},getAudioTracks(){return tracks}};
const window={addEventListener(){},removeEventListener(){},__ModuleLoader__:{load({factory}){factory(requireClient).apply({effect(){},locale:{bind:()=>k=>k},slots:{inject(n,reg){reg()},register(n,Comp){
  if(n.name==='settings.section')settings=Comp;
  if(n.name==='plugins.detail.actions')detailAction=Comp;
  if(n.name==='conversation.input.activity')render=Comp;
}}})}},
 AudioContext:class{sampleRate=16000;createGain(){return dummy}createMediaStreamSource(){return dummy}createScriptProcessor(){return processor={...dummy}}close(){}}};
const navigator={mediaDevices:{async getUserMedia(){return dummy}}};
async function fetch(path, init){if (settingsRequest) return settingsRequest(path, init);return {ok:true,text:async()=>JSON.stringify({ok:true,id:'x',ready:true,settings:{},engine:{provider:'cpu'},text:path.includes('/stop')?final:part,reason:path.includes('/stop')?reason:undefined})}}
vm.runInNewContext(readFileSync('./client.js','utf8'),{window,navigator,document:{},fetch,AbortController,setTimeout,clearTimeout,setInterval,clearInterval});
async function run(base,change='',cancel=false,options={}) {
 settingsRequest=null; stored=[];
 part=options.part??'Привет';final=options.final??'Привет.';reason=options.reason;
 tracks=options.tracks??[{readyState:'live',stop(){},addEventListener(){}}];
 let state={draft:base,phase:'plain',occurrences:[]},actions=[];
 const inputActions={captureInsertion:()=>({start:state.draft.length,end:state.draft.length}),
  setDraft(x){actions.push(['set',x]);state={...state,draft:x}},
  insertText(x){actions.push(['insert',x]);state={...state,draft:state.draft+x};return true}};
 const ui=()=>{i=0;return render({sessionId:'s',useInput:f=>f(state),inputActions,t:key=>key,locked:false})};
 const click=async label=>{const b=find(ui(),x=>x.type===primitives.Button && x.props?.['aria-label']===label);b.props.onClick({detail:1});await next()};
 const feed=async()=>{processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(4096)}});await next();ui()};
 await click('start');
 if(stored[0]==='recording'){
   await feed();
   if(change){state={...state,draft:state.draft+change};ui();if(!options.stopImmediately)await feed()}
   await click(cancel?'cancel':'stop');
 }
 return {draft:state.draft,actions,phase:stored[0],error:stored[2]};
}

test('client declares a Harness settings section and input activity', () => {
  assert.equal(typeof settings,'function');
  assert.equal(typeof render,'function');
  const pkg = JSON.parse(readFileSync('./package.json','utf8'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-primitives'));
});

test('only the enabled GigaAM bundle offers a shortcut to the existing settings form', () => {
  const { name } = JSON.parse(readFileSync('./package.json','utf8'));
  const pkg = { name, enabled:true };
  const button = node => find(node, el => el.type === primitives.Button);
  const modal = node => find(node, el => el.type === primitives.Modal);
  const show = (subject = {kind:'bundle',pkg}) => {
    i=0;
    return detailAction({ subject, t:key=>key });
  };
  stored=[];
  for (const subject of [{kind:'row', pkg}, {kind:'item'}, {kind:'bundle',pkg:{...pkg,name:'other'}},
    {kind:'bundle',pkg:{...pkg,enabled:false}}]) {
    assert.equal(show(subject), null);
  }
  assert.equal(modal(show()), undefined);
  button(show()).props.onClick();
  const dialog = modal(show());
  assert.equal(dialog.props.open, true);
  assert.ok(find(dialog, el=>el.type===settings));
  dialog.props.onClose();
  assert.equal(modal(show()), undefined);
});

function settingsFixture() {
  const config = {
    model: 'test', microphone: '', provider: 'cpu', preview: 'balanced', threads: 2, idle: 60,
    preload: false, autoDownload: true, debug: false, proxy: '', proxyUser: '',
  };
  const data = {
    settings: config, providers: ['cpu', 'cuda'], task: { state: 'idle' }, runtimeReady: true,
    models: [{ id: 'test', name: 'GigaAM', precision: 'INT4', size: 100, bytes: 0 }],
  };
  stored = [data, config];
  const requests = [];
  onLeave = null;
  settingsRequest = async (path, init) => {
    const action = path.split('?')[0].split('/').pop();
    if (action === 'update-settings') {
      const patch = JSON.parse(init.body);
      requests.push(patch);
      if (data.delay) await data.delay;
      if (data.fail) return {ok:false,text:async()=>JSON.stringify({error:{message:'Rejected'}})};
      const {proxyPassword, ...fields} = patch;
      data.settings = {...data.settings, ...fields};
    } else if (action !== 'status') requests.push(action);
    return {ok:true,text:async()=>JSON.stringify({ok:true,settings:data.settings,providers:data.providers,
      models:data.models,task:data.task,runtimeReady:true})};
  };
  const ui = () => { i = 0; return settings({ t: () => 'Диктовка' }); };
  const control = (name, match = () => true) => find(ui(), el => el.type === primitives[name] && match(el));
  return { ui, control, data, requests, leave: () => onLeave() };
}

test('downloaded models offer only verify and delete until an integrity check fails', async () => {
  const { control, data, requests } = settingsFixture();
  const model = data.models[0];
  const button = label => control('Button', el => el.c.includes(label));
  assert.ok(button('Скачать'));
  Object.assign(model, {present:true, bytes:25});
  assert.ok(button('Докачать'));
  assert.equal(button('Исправить'), undefined);
  Object.assign(model, {complete:true, bytes:100});
  data.task = {state:'error', model:model.id, error:'Network error'};
  assert.ok(button('Проверить'));
  assert.ok(button('Удалить'));
  for (const label of ['Исправить','Скачать','Докачать']) assert.equal(button(label), undefined);
  model.needsRepair = true;
  assert.ok(control('Tag', el => el.props.tone === 'warning'));
  const repair = button('Исправить');
  // The status response after a successful repair carries a fresh inventory.
  data.models = [{...model, needsRepair:false}];
  await repair.props.onClick();
  assert.deepEqual(requests, ['download']);
  assert.equal(button('Исправить'), undefined);
  assert.ok(button('Проверить'));
  assert.ok(button('Удалить'));
});

test('menus and switches save immediately without a form, even alongside an invalid number', async () => {
  const { ui, control, data, requests } = settingsFixture();
  assert.equal(find(ui(), el => el.type === primitives.SettingsForm), undefined);
  assert.equal(find(ui(), el => ['button','input','select'].includes(el.type)), undefined);
  const choice = find(ui(), el => el.props?.label === 'Устройство');
  const menu = choice.type(choice.props);
  assert.equal(menu.type, primitives.Menu);
  assert.equal(menu.props.anchor.type, primitives.Button);
  menu.props.onSelect('cuda');
  await next();
  assert.equal(data.settings.provider, 'cuda');
  const idle = () => control('Input', el => el.props.min === -1);
  idle().props.onChange({ target: { value: '3601' } });
  assert.equal(idle().props['aria-invalid'], true);
  control('Switch', el => el.props.label.includes('Прогревать')).props.onChange(true);
  await next();
  assert.equal(idle(), undefined);
  assert.deepEqual(requests, [{ provider: 'cuda' }, { preload: true }]);
  assert.equal(data.settings.idle, 60);
  stored[0].task = { state: 'running', id: 'task' };
  assert.equal(control('Switch').props.disabled, true);
  assert.equal(control('Button', el => el.c.includes('Скачать')).props.disabled, true);
  assert.equal(control('Button', el => el.c.includes('Приостановить')).props.disabled, false);
});

test('debounce text and flush just the last value on blur, action and unmount', async () => {
  const { ui, control, requests, leave } = settingsFixture();
  const type = value => control('Input').props.onChange({ target: { value } });
  type('1'); type('12');
  assert.deepEqual(requests, []);
  ui().props.onBlur({target: {tagName:'INPUT'}});
  await next();
  assert.deepEqual(requests, [{ threads: 12 }]);
  type('6');
  await control('Button', el => el.c.includes('Скачать')).props.onClick();
  assert.deepEqual(requests, [{ threads: 12 }, { threads: 6 }, 'download']);
  type('4');
  leave();
  await next();
  assert.deepEqual(requests.at(-1), { threads: 4 });
});

test('a delayed response cannot revert a newer edit and requests stay serialized', async () => {
  const { control, requests, data } = settingsFixture();
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  data.delay = pending;
  const toggle = () => control('Switch', el => el.props.label.includes('Прогревать'));
  toggle().props.onChange(true);
  await next();
  toggle().props.onChange(false);
  await next();
  assert.equal(requests.length, 1);
  assert.equal(toggle().props.checked, false);
  resolve();
  await next();
  assert.deepEqual(requests, [{preload:true}, {preload:false}]);
  assert.equal(data.settings.preload, false);
});

test('proxy secrets stay scoped to the account and errors block downloads until corrected', async () => {
  const { ui, control, data, requests } = settingsFixture();
  const edit = (field, text) => control('SettingsValueField', el => el.props.id === 'gd-' + field).props.onEdit(text);
  const password = () => control('SettingsSecretField');
  const download = () => control('Button', el => el.c.includes('Скачать'));
  edit('proxy', 'socks5h://proxy.local');
  edit('proxyUser', 'one');
  password().props.onEdit('fixture');
  edit('proxyUser', 'two');
  assert.equal(password().props.text, '');
  password().props.onEdit('fixture');
  edit('proxy', 'https://proxy.local');
  assert.equal(password().props.text, '');
  data.fail = true;
  await download().props.onClick();
  assert.deepEqual(requests, [{proxy:'https://proxy.local',proxyUser:'two'}]);
  assert.ok(find(ui(), el => el.props?.role === 'alert'));
  assert.equal(download().props.disabled, true);
  data.fail = false;
  control('Button', el => el.c.includes('Повторить')).props.onClick();
  await next();
  assert.equal(download().props.disabled, false);
  password().props.onEdit('fixture');
  await new Promise(resolve => setTimeout(resolve, 510));
  assert.deepEqual(requests.at(-1), {proxy:'https://proxy.local',proxyUser:'two',proxyPassword:'fixture'});
  assert.equal(password().props.text, '');
});

test('the optional activity log renders readable events without exposing raw payloads', () => {
  const { ui, data } = settingsFixture();
  data.settings.debug = true;
  data.diagnostics = [
    {time:'2026-12-19T00:10:00Z', event:'finish', seconds:2, ms:150, text:'private'},
    {time:'2026-12-19T00:10:05Z', event:'no_signal', seconds:1, ms:0, decodes:0},
    {time:'2026-12-19T00:10:10Z', event:'error', code:'engine_timeout'},
  ];
  const journal = find(ui(), el => el.props?.snapshot === data);
  const list = journal.type(journal.props);
  assert.ok(find(list, el => el.type === 'ol'));
  assert.match(JSON.stringify(list), /Движок не ответил вовремя/);
  assert.match(JSON.stringify(list), /150 мс/);
  assert.match(JSON.stringify(list), /Микрофон не передал звук/);
  assert.doesNotMatch(JSON.stringify(list), /за 0 мс/);
  assert.doesNotMatch(JSON.stringify(list), /private/);
  data.settings.debug = false;
  assert.equal(find(ui(), el => el.props?.snapshot === data), undefined);
});

test('dictation handles word boundaries, trailing space and cancel', async () => {
  assert.equal((await run('Текст')).draft,'Текст Привет.');
  assert.equal((await run('Текст ')).draft,'Текст Привет.');
  assert.equal((await run('')).draft,'Привет.');
  assert.equal((await run('Текст', '', true)).draft,'Текст');
});

test('manual typing after a preview keeps the edit and requires explicit insertion', async () => {
  const result=await run('Текст ', 'правка');
  assert.equal(result.phase,'ready');
  assert.equal(result.draft,'Текст правка');
  assert.equal(result.actions.some(([op]) => op === 'insert'),false);
});

test('rejected speech removes the current preview but keeps previous text and manual input', async () => {
  for (const reason of ['no_signal', 'too_quiet', 'unclear']) {
    const result = await run('Черновик', '!!', false, {part:"Of course, I'm not", final:'', reason, stopImmediately:true});
    assert.equal(result.phase, 'error');
    assert.equal(result.error, 'error.' + reason);
    assert.equal(result.draft, 'Черновик!!');
  }
  const prior = "Of course, I'm not!!";
  const retry = await run(prior, '', false, {part:'', final:'', reason:'no_signal'});
  assert.equal(retry.draft, prior);
  assert.deepEqual(retry.actions, []);
});

test('an empty or already ended microphone stream cannot start dictation', async () => {
  for (const tracks of [[], [{ readyState:'ended', stop() {}, addEventListener() {} }]]) {
    const result = await run('Текст', '', false, {tracks});
    assert.equal(result.error, 'error.mic_missing');
    assert.equal(result.draft, 'Текст');
    assert.deepEqual(result.actions, []);
  }
});

test('typing immediately before Stop never leaves a duplicate provisional phrase', async () => {
  const result = await run('Текст ', 'правка', false, {stopImmediately:true});
  assert.equal(result.phase, 'ready');
  assert.equal(result.draft, 'Текст правка');
});
