/** @param {number} frame */
export function frameState(frame){
 if(!Number.isInteger(frame)||frame<0||frame>=180)throw new Error('invalid frame');
 const t=Math.min(1,(frame%45)/12);
 return {step:Math.floor(frame/45),reveal:1-(1-t)**3,progress:frame/179};
}
