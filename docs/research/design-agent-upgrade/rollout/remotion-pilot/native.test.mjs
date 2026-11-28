import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
const api=await import('./native.mjs').catch(()=>({}));
test('full decode uses an available encoder in the stripped bundled ffmpeg',()=>{
 assert.equal(typeof api.decodeVideo,'function','full decode helper missing');
 const bin=join(process.env.MOTION_DEPS,'node_modules/@remotion/compositor-darwin-arm64');
 assert.equal(api.decodeVideo(join(bin,'ffmpeg'),process.env.MOTION_TEST_VIDEO),'');
});
test('bundled macOS ffprobe resolves private sibling dylibs from an unrelated cwd',()=>{
 assert.equal(typeof api.nativeCommand,'function','native library environment helper missing');
 const bin=join(process.env.MOTION_DEPS,'node_modules/@remotion/compositor-darwin-arm64');
 const text=api.nativeCommand(join(bin,'ffprobe'),['-version']);assert.match(text,/ffprobe version/);
});
