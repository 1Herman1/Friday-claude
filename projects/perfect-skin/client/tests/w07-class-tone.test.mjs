// Independent FAKE DOM/scheduler boundary. Product source compiled unchanged.
import {createRequire} from 'node:module'; import {readFileSync} from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict'; import {test} from 'node:test';
const require=createRequire(new URL('../../../../package.json',import.meta.url)); const {buildSync}=require('esbuild'), parse=require('postcss-selector-parser');
const code=buildSync({entryPoints:[new URL('../src/lib/button-glow.ts',import.meta.url).pathname],bundle:true,write:false,format:'cjs'}).outputFiles[0].text;
function fixture(){
 let serial=0, observer=null, options=null, deliveries=0, surfaceWrites=0; const records=[]; const queue=(type,target,attributeName)=>{if(observer&&options&&(type==='attributes'?options.attributeFilter.includes(attributeName):type==='characterData'?options.characterData:options.childList))records.push({type,target,attributeName})};const frames=new Map(),timers=new Map(), listeners=[], nodes=[];let doc;
 function matchSeq(seq,e){
  const split=seq.map(n=>n.type==='combinator').lastIndexOf(true);
  if(!seq.slice(split+1).every(n=>{
   if(n.type==='tag')return e.tag===n.value;
   if(n.type==='class')return (e.attrs.get('class')||'').split(/\s+/).includes(n.value);
   if(n.type==='attribute') {assert(!n.operator||n.operator==='=');return n.operator?e.attrs.get(n.attribute)===n.value:e.attrs.has(n.attribute)}
   if(n.type==='pseudo'){
    if(n.value===':disabled') {if(e.attrs.has('disabled'))return true;for(let p=e.parent;p;p=p.parent)if(p.tag==='fieldset'&&p.attrs.has('disabled')){const legend=p.children.find(n=>n.tag==='legend');if(!legend||!legend.contains(e))return true}return false;}
    if(n.value===':is'||n.value===':where')return n.nodes.some(s=>matchSeq(s.nodes,e));
    if(n.value===':not')return !n.nodes.some(s=>matchSeq(s.nodes,e));
   }
   throw Error('Unsupported selector '+n.toString());
  })) return false;
  if(split<0)return true; assert([' ','>'].includes(seq[split].value));for(let p=e.parent;p;p=seq[split].value==='>'?null:p.parent)if(matchSeq(seq.slice(0,split),p))return true;return false;
 }
 class Element{
  constructor(tag='button',attrs={},parent=null){this.tag=tag;this.attrs=new Map(Object.entries(attrs));this.parent=parent;this.children=[];parent?.children.push(this);this.isConnected=true;this.style=new Map();this.style.setProperty=(k,v)=>{this.style.set(k,v);queue('attributes',this,'style')};this.style.removeProperty=k=>{this.style.delete(k);queue('attributes',this,'style')};this.rect={left:10,top:10,right:110,bottom:54,width:100,height:44};nodes.push(this)}
  matches(s){return parse().astSync(s).nodes.some(sel=>matchSeq(sel.nodes,this))}
  closest(s){for(let e=this;e;e=e.parent)if(e.matches(s))return e;return null}
  contains(n){for(let e=n;e;e=e.parent)if(e===this)return true;return false}
  setAttribute(k,v){if(k==='data-ps-glow-surface')surfaceWrites++;this.attrs.set(k,String(v));queue('attributes',this,k)}
  removeAttribute(k){if(this.attrs.delete(k))queue('attributes',this,k)}
  getBoundingClientRect(){return this.rect}
 }
 const eventTarget=name=>({addEventListener(type,fn,opts){listeners.push({name,type,fn,opts})},removeEventListener(type,fn){const i=listeners.findIndex(l=>l.name===name&&l.type===type&&l.fn===fn);if(i>=0)listeners.splice(i,1)}});
 doc={...eventTarget('document'),hidden:false,documentElement:{},querySelectorAll:s=>nodes.filter(e=>e.matches(s))};const media=[{...eventTarget('reduced'),matches:false},{...eventTarget('fine'),matches:true}];const win={...eventTarget('window'),location:{pathname:'/catalog'},innerHeight:800,innerWidth:1280,matchMedia:q=>media[q.includes('reduce')?0:1],setTimeout(fn,ms){assert.equal(ms,120);timers.set(++serial,fn);return serial},clearTimeout:id=>timers.delete(id)};
 const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,window:win,document:doc,Element,Node:Element,MutationObserver:class{constructor(fn){observer=fn}observe(_,o){options=o}disconnect(){observer=null;records.length=0}},requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial},cancelAnimationFrame:id=>frames.delete(id)});
 const dispose=module.exports.initButtonGlow();const emit=(name,type,target,extra={})=>{for(const l of [...listeners])if(l.name===name&&l.type===type)l.fn({target,pointerType:'mouse',clientX:35,clientY:30,...extra})};const flush=map=>{const values=[...map.values()];map.clear();for(const f of values)f()};
 return {Element,doc,win,media,nodes,frames,timers,listeners,dispose,emit,paint:()=>flush(frames),settle:()=>flush(timers),mutate:()=>{if(records.length&&observer){deliveries++;observer(records.splice(0))}},childList:()=>queue('childList',doc),textChange:()=>queue('characterData',doc),stats:()=>({deliveries,surfaceWrites,queued:records.length}),move:(e,extra={})=>emit('document','pointermove',e,extra),options:()=>options};
}
const surface = e => e.attrs.get('data-ps-glow-surface')
const start = () => {
  const f = fixture(), e = new f.Element('button', {class: 'ps-button bg-primary'})
  f.move(e); f.paint(); assert.equal(surface(e), 'light')
  return {f, e}
}

test('class-only Bestseller success→added refreshes hue without pointermove or childList', () => {
  const {f, e} = start()
  e.setAttribute('class', 'ps-button border border-primary text-primary bg-card')
  f.mutate()
  assert.equal(surface(e), 'ink')
  assert.equal(e.style.get('--ps-mx'), '25.00px')
  assert.equal(e.style.get('--ps-my'), '20.00px')
  assert.equal(e.attrs.has('data-ps-glow'), true)
  assert.equal(f.frames.size + f.timers.size, 0)
  f.dispose()
})

test('childList positive control still refreshes the same class transition', () => {
  const {f, e} = start()
  e.setAttribute('class', 'ps-button bg-card'); f.childList(); f.mutate()
  assert.equal(surface(e), 'ink'); f.dispose()
})

test('repeated transitions and identical class writes remain bounded per mutation batch', () => {
  const {f, e} = start()
  for (let i = 0; i < 20; i++) {
    const value = i % 2 ? 'ps-button bg-primary' : 'ps-button bg-card'
    const before = f.stats()
    for (let j = 0; j < 20; j++) e.setAttribute('class', value)
    f.mutate()
    assert.equal(surface(e), i % 2 ? 'light' : 'ink')
    assert.equal(f.stats().deliveries - before.deliveries, 1)
    assert.equal(f.stats().surfaceWrites - before.surfaceWrites, 1)
    f.mutate()
    assert.equal(f.stats().queued, 0)
    assert.equal(f.stats().deliveries - before.deliveries, 1)
    assert.equal(f.frames.size + f.timers.size, 0)
  }
  f.dispose()
})

test('own attributes and coordinate style writes cannot feed back into the observer', () => {
  const {f, e} = start()
  assert.equal(f.stats().queued, 0)
  const before = f.stats()
  for (let i = 0; i < 20; i++) { f.move(e); f.paint(); f.mutate() }
  assert.equal(f.stats().deliveries, before.deliveries)
  assert.equal(f.stats().queued, 0)
  e.setAttribute('class', 'ps-button bg-card'); f.mutate()
  assert.equal(surface(e), 'ink')
  const after = f.stats(); f.mutate()
  assert.deepEqual(f.stats(), after)
  assert.equal(f.frames.size + f.timers.size, 0)
  f.dispose()
})

test('pending class update uses newest hue; disabled ancestor clears active coordinates', () => {
  const f = fixture(), parent = new f.Element('main'), e = new f.Element('button', {class: 'ps-button bg-primary'}, parent)
  f.move(e); e.setAttribute('class', 'ps-button bg-card'); f.mutate()
  assert.equal(f.frames.size, 1); f.paint(); assert.equal(surface(e), 'ink')
  parent.setAttribute('inert', ''); f.mutate()
  assert.equal(e.attrs.has('data-ps-glow'), false)
  assert.equal(e.style.size, 0); assert.equal(f.frames.size + f.timers.size, 0)
  f.dispose()
})

test('dispose drains queued class records, active/fading styles, listeners and pending frames', () => {
  for (const phase of ['pending', 'active', 'fading']) {
    const f = fixture(), e = new f.Element('button', {class: 'ps-button bg-primary'})
    f.move(e)
    if (phase !== 'pending') f.paint()
    if (phase === 'fading') f.emit('document', 'pointerout', e, {relatedTarget: null})
    e.setAttribute('class', 'ps-button bg-card')
    f.dispose(); f.mutate(); f.paint(); f.settle()
    assert.equal(f.stats().queued, 0)
    assert.equal(e.attrs.has('data-ps-glow-surface'), false)
    assert.equal(e.attrs.has('data-ps-glow'), false)
    assert.equal(e.style.size, 0)
    assert.equal(f.frames.size + f.timers.size + f.listeners.length, 0)
    e.setAttribute('class', 'ps-button bg-primary'); f.move(e); f.mutate(); f.paint()
    assert.equal(e.attrs.has('data-ps-glow-surface'), false)
  }
})


test('stationary pointer: class-hidden or displaced active control clears immediately', () => {
  for (const rect of [
    {left:0, top:0, right:0, bottom:0, width:0, height:0},
    {left:10, top:900, right:110, bottom:944, width:100, height:44},
    {left:100, top:10, right:200, bottom:54, width:100, height:44},
  ]) {
    const {f, e} = start()
    e.rect = rect
    e.setAttribute('class', 'ps-button bg-primary hidden')
    f.mutate()
    assert.equal(e.attrs.has('data-ps-glow'), false)
    assert.equal(e.style.size, 0)
    assert.equal(f.frames.size + f.timers.size, 0)
    f.dispose()
  }
})

test('stationary pointer: text layout change follows the original client position', () => {
  const {f, e} = start()
  e.rect = {left:20, top:15, right:120, bottom:59, width:100, height:44}
  f.textChange()
  f.mutate()
  assert.equal(e.style.get('--ps-mx'), '15.00px')
  assert.equal(e.style.get('--ps-my'), '15.00px')
  assert.equal(e.attrs.has('data-ps-glow'), true)
  assert.equal(f.frames.size + f.timers.size, 0)
  f.dispose()
})

const changeLayout = (f, e, kind, left, width = 100) => {
  e.rect = {left, top:10, right:left + width, bottom:54, width, height:44}
  if (kind === 'class') e.setAttribute('class', 'ps-button bg-card')
  else f.textChange()
  const before = f.stats().deliveries
  f.mutate()
  assert.equal(f.stats().deliveries, before + 1, 'real observer admission must deliver the mutation')
}
const drained = (f, e) => {
  f.dispose(); f.paint(); f.settle(); f.mutate()
  assert.equal(e.style.size, 0)
  assert.equal(e.attrs.has('data-ps-glow'), false)
  assert.equal(e.attrs.has('data-ps-glow-surface'), false)
  assert.equal(f.frames.size + f.timers.size + f.listeners.length + f.stats().queued, 0)
}

for (const kind of ['class', 'characterData']) {
  test(`07-AFFECTED-R1-F01: ${kind} before RAF preserves latest valid pending point`, () => {
    const {f, e} = start()
    try {
      f.move(e, {clientX:75})
      assert.equal(f.frames.size, 1)
      changeLayout(f, e, kind, 50)
      assert.equal(f.frames.size, 1, 'old painted point must not cancel the latest valid RAF')
      f.paint()
      assert.equal(e.attrs.has('data-ps-glow'), true)
      assert.equal(e.style.get('--ps-mx'), '25.00px')
      assert.equal(e.style.get('--ps-my'), '20.00px')
      assert.equal(surface(e), kind === 'class' ? 'ink' : 'light')
      assert.equal(f.frames.size + f.timers.size + f.stats().queued, 0)
    } finally { drained(f, e) }
  })

  test(`07-AFFECTED-R1-F01: ${kind} rejects invalid latest pending point despite valid painted point`, () => {
    const {f, e} = start()
    try {
      f.move(e, {clientX:75})
      changeLayout(f, e, kind, 10, 50) // Painted 35 is inside; latest 75 is outside.
      f.paint(); f.settle(); f.mutate()
      assert.equal(e.attrs.has('data-ps-glow'), false)
      assert.equal(e.style.size, 0)
      assert.equal(f.frames.size + f.timers.size + f.stats().queued, 0)
    } finally { drained(f, e) }
  })

  test(`07-AFFECTED-R1-F01: ${kind} right edge remains outside with pending input`, () => {
    const {f, e} = start()
    try {
      f.move(e, {clientX:75})
      changeLayout(f, e, kind, 10, 65)
      f.paint()
      assert.equal(e.attrs.has('data-ps-glow'), false)
      assert.equal(e.style.size, 0)
      assert.equal(f.frames.size + f.timers.size + f.stats().queued, 0)
    } finally { drained(f, e) }
  })
}

test('07-AFFECTED-R1-F01: cancelled generation cannot consume a newer pending frame', () => {
  const {f, e} = start()
  try {
    f.move(e, {clientX:75})
    const stale = [...f.frames.values()][0]
    changeLayout(f, e, 'class', 10, 50)
    assert.equal(f.frames.size, 0)
    assert.equal(e.style.size, 0)
    f.move(e, {clientX:40})
    stale()
    assert.equal(f.frames.size, 1)
    assert.equal(e.attrs.has('data-ps-glow'), false)
    f.paint()
    assert.equal(e.style.get('--ps-mx'), '30.00px')
    assert.equal(e.attrs.has('data-ps-glow'), true)
  } finally { drained(f, e) }
})

test('07-AFFECTED-R1-F01: valid pending input still obeys invalidation and end cleanup', () => {
  for (const end of ['hidden', 'disabled', 'reduced', 'offscreen', 'pointerout', 'dispose']) {
    const {f, e} = start()
    try {
      f.move(e, {clientX:75})
      changeLayout(f, e, 'class', 50)
      const stale = [...f.frames.values()][0]
      assert.equal(typeof stale, 'function')
      if (end === 'hidden') { e.setAttribute('hidden', ''); f.mutate() }
      if (end === 'disabled') { e.setAttribute('disabled', ''); f.mutate() }
      if (end === 'reduced') { f.media[0].matches = true; f.emit('reduced', 'change', e) }
      if (end === 'offscreen') { e.rect = {left:50, top:900, right:150, bottom:944, width:100, height:44}; f.textChange(); f.mutate() }
      if (end === 'pointerout') f.emit('document', 'pointerout', e, {relatedTarget:null})
      if (end === 'dispose') f.dispose()
      stale(); f.paint(); f.settle(); f.mutate()
      assert.equal(e.attrs.has('data-ps-glow'), false, end)
      assert.equal(e.style.size, 0, end)
      assert.equal(f.frames.size + f.timers.size + f.stats().queued, 0, end)
    } finally { drained(f, e) }
  }
})
