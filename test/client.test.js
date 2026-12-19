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
const dummy={connect(){},disconnect(){},gain:{value:1},getTracks(){return []},getAudioTracks(){return []}};
const window={__ModuleLoader__:{load({factory}){factory(()=>React).apply({effect(){},locale:{bind:()=>k=>k},slots:{inject(n,reg){reg()},register(n,Comp){if(n.name==='settings.section')settings=Comp;else render=Comp}}})}},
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
 const click=async label=>{const b=ui().c.find(x=>x.props?.['aria-label']===label);b.props.onClick({detail:1});await next()};
 const feed=async()=>{processor.onaudioprocess({inputBuffer:{getChannelData:()=>new Float32Array(4096)}});await next();ui()};
 await click('start'); await feed();
 if(change){state={...state,draft:state.draft+change};ui();await feed()}
 await click(cancel?'cancel':'stop');return {draft:state.draft,actions,phase:stored[0]};
}

test('client declares a Harness settings section and input activity', () => {
  assert.equal(typeof settings,'function');
  assert.equal(typeof render,'function');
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
