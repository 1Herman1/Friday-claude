import {existsSync,statSync} from 'node:fs';
export {frameState} from './progression.mjs';
export function validateMedia(path,probe){
 if(!existsSync(path)||!statSync(path).isFile()||statSync(path).size===0)throw new Error('missing or empty render');
 if(!Array.isArray(probe?.streams)||probe.streams.length!==1)throw new Error('invalid metadata: exactly one silent video stream required');
 const v=probe.streams[0];
 if(v.codec_type!=='video'||v.codec_name!=='h264'||v.width!==1280||v.height!==720||v.r_frame_rate!=='30/1'||v.avg_frame_rate!=='30/1'||Number(v.nb_read_frames)!==180||Number(v.duration)!==6||Number(probe.format?.duration)!==6)throw new Error('invalid metadata');
 return true;
}
export function validateSpec(spec){
 for(const [key,max] of [['fps',60],['durationInFrames',1800],['width',1920],['height',1080]])if(!Number.isInteger(spec[key])||spec[key]<=0||spec[key]>max)throw new Error('invalid bounded '+key);
 if(spec.fps!==30||spec.durationInFrames!==180||spec.width!==1280||spec.height!==720)throw new Error('pilot spec mismatch');
 return true;
}
