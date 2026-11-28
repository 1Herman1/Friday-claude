import assert from 'node:assert/strict';
import {lifecycleAction} from './policy.ts';
assert.equal(lifecycleAction(false,true,false,false),'freeze');
assert.equal(lifecycleAction(false,false,true,true),'cancel');
assert.equal(lifecycleAction(false,true,false,true),'cancel');
assert.equal(lifecycleAction(false,false,false,false),'none');
assert.equal(lifecycleAction(false,false,false,true),'none');
assert.equal(lifecycleAction(true,true,true,true),'none');
console.log('PASS 6 pure lifecycle decisions: hidden/offscreen/visible/grab/destroyed; not a native visibility test');
