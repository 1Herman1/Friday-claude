import {execFileSync} from 'node:child_process';
import {dirname} from 'node:path';
export function decodeVideo(executable,video){return nativeCommand(executable,['-v','error','-xerror','-i',video,'-map','0:v:0','-c:v','rawvideo','-f','null','-']);}
export function nativeCommand(executable,args){
 const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')&&!['PYTHONPATH','NODE_PATH','NODEPATH'].includes(k)));
 if(process.platform==='darwin')env.DYLD_LIBRARY_PATH=dirname(executable);
 return execFileSync(executable,args,{env,encoding:'utf8',maxBuffer:32*1024*1024});
}
