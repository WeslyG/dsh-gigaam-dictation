import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const next=()=>new Promise(resolve=>setImmediate(resolve));
let settings,render,processor,stored=[],i=0,part='Привет',final='Привет.';
const React={
  createElement:(type,props,...c)=>({type,props,c:c.flat()}),
  useLayoutEffect(){},useEffect(){},useCallback:f=>f,
  useRef(x){return stored[i++]??={current:x}},
  useState(x){const n=i++;return [stored[n]??=x,x=>{stored[n]=x}]}
};
const primitives = Object.fromEntries([
  'SettingsForm','SettingsValueField','SettingsSecretField','Button','Input','Menu','Switch','Tag','Tooltip',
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
const dummy={connect(){},disconnect(){},gain:{value:1},getTracks(){return []},getAudioTracks(){return []}};
const window={__ModuleLoader__:{load({factory}){factory(requireClient).apply({effect(){},locale:{bind:()=>k=>k},slots:{inject(n,reg){reg()},register(n,Comp){if(n.name==='settings.section')settings=Comp;else render=Comp}}})}},
 AudioContext:class{sampleRate=16000;createGain(){return dummy}createMediaStreamSource(){return dummy}createScriptProcessor(){return processor={...dummy}}close(){}}};
const navigator={mediaDevices:{async getUserMedia(){return dummy}}};
async function fetch(path){return {ok:true,text:async()=>JSON.stringify({ok:true,id:'x',ready:true,settings:{},engine:{provider:'cpu'},text:path.includes('/stop')?final:part})}}
vm.runInNewContext(readFileSync('./client.js','utf8'),{window,navigator,document:{},fetch,AbortController,setTimeout,clearTimeout,setInterval,clearInterval});
async function run(base,change='',cancel=false) {
 stored=[];
 let state={draft:base,phase:'plain',occurrences:[]},actions=[];
 const inputActions={captureInsertion:()=>({start:state.draft.length,end:state.draft.length}),
  setDraft(x){actions.push(['set',x]);state={...state,draft:x}},
  insertText(x){actions.push(['insert',x]);state={...state,draft:state.draft+x};return true}};
 const ui=()=>{i=0;return render({sessionId:'s',useInput:f=>f(state),inputActions,t:key=>key,locked:false})};
 const click=async label=>{const b=find(ui(),x=>x.type===primitives.Button && x.props?.['aria-label']===label);b.props.onClick({detail:1});await next()};
 const feed=async()=>{processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(4096)}});await next();ui()};
 await click('start'); await feed();
 if(change){state={...state,draft:state.draft+change};ui();await feed()}
 await click(cancel?'cancel':'stop');return {draft:state.draft,actions,phase:stored[0]};
}

test('client declares a Harness settings section and input activity', () => {
  assert.equal(typeof settings,'function');
  assert.equal(typeof render,'function');
  const pkg = JSON.parse(readFileSync('./package.json','utf8'));
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-primitives'));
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
  const ui = () => { i = 0; return settings({ t: () => 'Диктовка' }); };
  const control = (name, match = () => true) => find(ui(), el => el.type === primitives[name] && match(el));
  return { ui, control, data };
}

test('native form stages menu, switch and number changes and discards invalid drafts', () => {
  const { ui, control, data } = settingsFixture();
  const form = () => control('SettingsForm').props;
  const download = () => control('Button', el => el.c.includes('Скачать')).props;
  assert.equal(form().state.dirty, false);
  assert.equal(download().disabled, false);
  assert.equal(find(ui(), el => ['button','input','select'].includes(el.type)), undefined);
  const choice = find(ui(), el => el.props?.label === 'Устройство');
  const menu = choice.type(choice.props);
  assert.equal(menu.type, primitives.Menu);
  assert.equal(menu.props.anchor.type, primitives.Button);
  menu.props.onSelect('cuda');
  assert.equal(form().state.dirty, true);
  assert.equal(download().disabled, true);
  assert.equal(data.settings.provider, 'cpu');
  const idle = () => control('Input', el => el.props.min === -1);
  idle().props.onChange({ target: { value: '3601' } });
  assert.equal(form().state.invalid, true);
  control('Switch', el => el.props.label.includes('Прогревать')).props.onChange(true);
  assert.equal(idle(), undefined);
  assert.equal(form().state.invalid, false);
  form().onDiscard();
  assert.equal(form().state.dirty, false);
  assert.equal(idle().props.value, 60);
  data.task = { state: 'running', id: 'task' };
  assert.equal(control('Switch').props.disabled, true);
  assert.equal(download().disabled, true);
  assert.equal(control('Button', el => el.c.includes('Приостановить')).props.disabled, false);
});

test('native secret field clears the password on identity changes and discard', () => {
  const { control } = settingsFixture();
  const edit = (field, text) => control('SettingsValueField', el => el.props.id === 'gd-' + field).props.onEdit(text);
  const password = () => control('SettingsSecretField');
  assert.equal(password(), undefined);
  edit('proxy', 'socks5h://proxy.local');
  edit('proxyUser', 'one');
  password().props.onEdit('fixture');
  edit('proxyUser', 'two');
  assert.equal(password().props.text, '');
  password().props.onEdit('fixture');
  edit('proxy', 'https://proxy.local');
  assert.equal(password().props.text, '');
  control('SettingsForm').props.onDiscard();
  assert.equal(password(), undefined);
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
