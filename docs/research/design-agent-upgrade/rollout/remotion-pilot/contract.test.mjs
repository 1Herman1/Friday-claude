import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
const api=await import('./contract.mjs').catch(()=>({}));
test('four ordered learning beats, bounded pure progression and readable hold',()=>{
 assert.equal(typeof api.frameState,'function','missing frame progression');
 for(const [frame,step] of [[0,0],[44,0],[45,1],[89,1],[90,2],[134,2],[135,3],[179,3]]){const a=api.frameState(frame);assert.equal(a.step,step);assert.deepEqual(a,api.frameState(frame));assert.ok(a.reveal>=0&&a.reveal<=1);}
 assert.equal(api.frameState(0).reveal,0);assert.equal(api.frameState(12).reveal,1);assert.equal(api.frameState(179).progress,1);
 for(const frame of [-1,180,NaN,1.2])assert.throws(()=>api.frameState(frame),/frame/);
});
const valid={streams:[{codec_type:'video',codec_name:'h264',width:1280,height:720,r_frame_rate:'30/1',avg_frame_rate:'30/1',nb_read_frames:'180',duration:'6.000000'}],format:{duration:'6.000000'}};
test('reject invalid output metadata, empty file, audio and unbounded composition',()=>{
 const fixture=mkdtempSync(join(process.env.TMPDIR,'r7-meta-'));const file=join(fixture,'fake-not-media');writeFileSync(file,'fixture only');
 for(const probe of [{},{...valid,streams:[]},{...valid,streams:[...valid.streams,{codec_type:'audio'}]},...['codec_name','width','height','r_frame_rate','avg_frame_rate','nb_read_frames','duration'].map(k=>({...valid,streams:[{...valid.streams[0],[k]:'bad'}]})),{...valid,format:{duration:'0'}}])assert.throws(()=>api.validateMedia(file,probe),/metadata/);
 assert.equal(api.validateMedia(file,valid),true);
 writeFileSync(file,'');assert.throws(()=>api.validateMedia(file,valid),/empty/);
 assert.equal(typeof api.validateSpec,'function');
 for(const v of [0,-1,NaN,Infinity,1.5,100000]) assert.throws(()=>api.validateSpec({fps:v,durationInFrames:180,width:1280,height:720}));
 assert.equal(api.validateSpec({fps:30,durationInFrames:180,width:1280,height:720}),true);
});
test('missing rendered file must never be accepted',()=>{
 assert.equal(typeof api.validateMedia,'function','missing render validation implementation');
 const fixture=mkdtempSync(join(process.env.TMPDIR,'r7-missing-'));
 assert.throws(()=>api.validateMedia(join(fixture,'absent.mp4'),{}),/missing|empty/);
});
