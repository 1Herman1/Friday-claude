import {readFileSync} from 'node:fs';
import { expect,test as base } from 'playwright/test';
import { mode,targetURL,isSafeRead,expectedItems,FIXTURE_ID,HASH } from './contract.mjs';
import { freshBoard,procurement } from './fixtures.mjs';
const env=process.env;
const target=targetURL(env);
export const runMode=mode(env);
export const test=base.extend({
  qa:async({context},use)=>{
    base.skip(!target,'BLOCKED: задайте SARGIZE_QA_TARGET_URL');
    const board=freshBoard(), violations=[];
    // Optional bundled HTML is read locally only in fixture mode; no static fallback to a live server.
    const htmlFixture=runMode==='fixture'&&env.SARGIZE_QA_DASHBOARD_HTML?readFileSync(env.SARGIZE_QA_DASHBOARD_HTML,'utf8'):null;
    const specimen=expectedItems(env);
    let workFailure=0,workTimeout=false,itemFailure=0;
    const setFailure=(status)=>{workFailure=status;};
    const reply=(route,status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    await context.route('**/*',async route=>{
      const req=route.request(), url=new URL(req.url()), method=req.method();
      if(!['http:','https:'].includes(url.protocol)) return route.continue();
      // Explicitly block any remote side effects. Service workers are disabled in config.
      if(runMode==='readonly'){
        if(!isSafeRead(method)){violations.push(method+' '+url.pathname);return route.abort('blockedbyclient');}
        return route.continue();
      }
      if(url.origin!==target.origin) return route.abort('blockedbyclient');
      if(!url.pathname.startsWith('/api/')){
        if(htmlFixture!==null){
          if(method==='GET'&&url.pathname==='/')return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:htmlFixture});
          if(method==='GET'&&url.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
          violations.push(method+' '+url.pathname);return route.abort('blockedbyclient');
        }
        // Static QA target only, never proxy application mutations to a backend.
        if(!isSafeRead(method)){violations.push(method+' '+url.pathname);return route.abort('blockedbyclient');}
        return route.continue();
      }
      const p=url.pathname;
      if(method==='GET') {
        if(p==='/api/board')return reply(route,200,board);
        if(p==='/api/keywords')return reply(route,200,{keywords:[]});
        if(p==='/api/runner')return reply(route,200,{online:false,busy:false,summary:null});
        if(p==='/api/mcp-status')return reply(route,200,{connected:false});
        if(p==='/api/analysis-status')return reply(route,200,{processed:0});
        if(p==='/api/procurement-items'){
          if(itemFailure)return reply(route,itemFailure,{error:'Моделируем сетевой отказ'});
          if(url.searchParams.get('id')===FIXTURE_ID&&url.searchParams.get('version')===HASH)return reply(route,200,procurement);
          return reply(route,200,{schema:2,version:'',status:'no-originals',items:[],warnings:[]});
        }
        if(p.startsWith('/api/file/'))return route.fulfill({status:200,contentType:'text/plain',headers:{'content-disposition':'attachment; filename=fixture.txt'},body:'Synthetic QA fixture. No customer data.'});
      }
      if(method==='POST'&&p==='/api/work'){
        if(workTimeout)return route.abort('timedout');
        if(workFailure)return reply(route,workFailure,{success:false,error:'Моделируем сетевой отказ'});
        const body=req.postDataJSON();
        const row=board.rows.find(r=>r.reg===body.id);
        if(!row||body.action!=='triage'||!['phase','archive','favorite'].includes(body.field))return reply(route,400,{error:'Неизвестный тестовый сценарий'});
        row.triage={...row.triage,[body.field]:body.value};
        return reply(route,200,{triage:row.triage,log:[],notice:'Сохранено в тестовом API'});
      }
      violations.push(method+' '+url.pathname);
      return reply(route,503,{success:false,error:'Внешнее действие заблокировано тестовой средой'});
    });
    await use({board,specimen,setFailure,setTimeout:v=>{workTimeout=v;},setItemFailure:v=>{itemFailure=v;},violations});
    // Any attempted non-read request in readonly is a finding, not a pass.
    if(runMode==='readonly')expect(violations,'В readonly приложение попыталось выполнить запись').toEqual([]);
  }
});
test.beforeEach(() => test.skip(!target,'BLOCKED: задайте SARGIZE_QA_TARGET_URL'));
export { expect };
export function cardFor(page,number){return page.locator('#list details.tender').filter({has:page.locator('summary .meta').filter({hasText:new RegExp('(?:^|\\s)№ '+number+'(?:\\s|$)')})});}
export async function go(page,hash='overview'){
  await page.goto('/#'+hash);
  await expect(page.locator('#page-load')).toBeEmpty();
  await expect(page.locator('#headline')).toBeAttached();
}
export async function findCard(page,number){
  await page.locator('#search').fill(number);
  const card=cardFor(page,number);
  await expect(card).toHaveCount(1);
  return card;
}
export async function openCard(page,number){
  await go(page,'tender='+encodeURIComponent(number));
  const card=cardFor(page,number);
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute('open','');
  return card;
}
export async function assertItems(card,spec){
  const section=card.locator('[data-procurement-items]');
  await expect(section).toBeVisible();
  await expect(section).toContainText('Состав закупки');
  const items=section.locator('[data-procurement-item]');
  await expect(items).toHaveCount(spec.count);
  // Match each expected line to one distinct rendered line, including duplicate names.
  const rendered=await items.evaluateAll(nodes => nodes.map(n=>({text:n.textContent,quantity:n.querySelector('.procurement-qty')?.textContent||''})));
  const used=new Set();
  const norm=s=>s.replace(/\s+/gu,' ').trim().toLowerCase();
  for(const entry of spec.rows){
    const patterns=[entry.name,...entry.contains].map(norm);
    const quantity=norm(entry.quantity);
    const index=rendered.findIndex((line,i)=>!used.has(i)&&patterns.every(pattern=>norm(line.text).includes(pattern))&&(norm(line.quantity)===quantity||norm(line.quantity).startsWith(quantity+' ')));
    expect(index>=0,'Позиция не найдена или потерялась при дедупликации').toBe(true);
    used.add(index);
  }
}
