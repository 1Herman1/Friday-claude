import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mode,targetURL,isSafeRead,expectedItems,ROLES } from './contract.mjs';
test('five distinct role profiles',()=>{assert.equal(ROLES.length,5);assert.equal(new Set(ROLES.map(r=>r.id)).size,5);assert(ROLES.every(r=>r.tasks.length>=3));});
test('readonly is default and denies write methods',()=>{assert.equal(mode({}),'readonly');assert.equal(isSafeRead('GET'),true);for(const verb of ['POST','PUT','PATCH','DELETE','TRACE'])assert.equal(isSafeRead(verb),false);});
test('fixture rejects remote origins and credentials',()=>{for(const u of ['https://example.com/','https://user:pass@127.0.0.1/','http://localhost/private?token=bad'])assert.throws(()=>targetURL({SARGIZE_QA_MODE:'fixture', SARGIZE_QA_TARGET_URL:u}));assert.equal(targetURL({SARGIZE_QA_MODE:'fixture',SARGIZE_QA_TARGET_URL:'http://127.0.0.1:8787'}).origin,'http://127.0.0.1:8787');});
test('repeated product name must remain separate for different specs',()=>{const e=expectedItems({SARGIZE_QA_MODE:'fixture'});assert.equal(e.count,2);assert.equal(e.rows[0].name,e.rows[1].name);assert.notDeepEqual(e.rows[0].contains,e.rows[1].contains);assert.equal(expectedItems({}),null);});
