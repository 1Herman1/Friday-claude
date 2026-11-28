import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame} from 'remotion';
import {frameState} from './progression.mjs';

// Decide / Learn. Original technical specimen, not a client design-system proposal.
const beats = [
 {label:'Бриф', title:'Сначала — задача.', text:'Одна мысль. Шесть секунд.', code:'brief → одна учебная последовательность'},
 {label:'Композиция', title:'Затем — кадр.', text:'Текст, ритм и ясная иерархия.', code:'React → композиция 1280 × 720'},
 {label:'Рендер', title:'Код становится видео.', text:'Каждый кадр задан во времени.', code:'Remotion → H.264 · 30 кадров/с'},
 {label:'Проверка', title:'Не только экспорт.', text:'Проверяем файл и смотрим результат.', code:'файл → кадры → просмотр'},
] as const;
export const Lesson: React.FC = () => {
 const frame=useCurrentFrame();const state=frameState(frame);const beat=beats[state.step];
 return <AbsoluteFill style={{backgroundColor:'#f3efe6',color:'#242824',padding:64,fontFamily:'Helvetica, sans-serif'}}>
  <div style={{display:'flex',justifyContent:'space-between',fontSize:20,letterSpacing:'0.08em'}}><span>ИЗ КОДА — В ВИДЕО</span><span>ТЕХНИЧЕСКИЙ ЭТЮД / 01</span></div>
  <div style={{display:'flex',gap:34,marginTop:54,fontSize:24}}>{beats.map((b,i)=><div key={b.label} style={{color:i===state.step?'#a64121':'#60665f',opacity:i<=state.step?1:0.65}}><span style={{fontVariantNumeric:'tabular-nums',marginRight:12}}>{String(i+1).padStart(2,'0')}</span>{b.label}</div>)}</div>
  <div style={{marginTop:64,opacity:0.35+0.65*state.reveal,transform:`translateY(${10*(1-state.reveal)}px)`}}>
   <h1 style={{fontFamily:'Georgia, serif',fontSize:70,fontWeight:400,letterSpacing:'-0.035em',lineHeight:1.12,margin:0,maxWidth:1120}}>{beat.title}</h1>
   <p style={{fontSize:30,lineHeight:1.4,marginTop:24,maxWidth:1000}}>{beat.text}</p>
  </div>
  <div style={{position:'absolute',left:64,right:64,bottom:100,borderTop:'1px solid #b6b8ac',paddingTop:24,fontFamily:'Menlo, monospace',fontSize:22}}>{beat.code}</div>
  <div style={{position:'absolute',left:64,bottom:54,fontSize:18,color:'#60665f'}}>Независимая оценка инструмента · без клиентских материалов</div>
  <div style={{position:'absolute',left:64,right:64,bottom:32,height:3,backgroundColor:'#d3d4c9'}}><div style={{height:3,backgroundColor:'#a64121',transform:`scaleX(${state.progress})`,transformOrigin:'left'}}/></div>
 </AbsoluteFill>;
};
const Root: React.FC=()=> <Composition id="CodeToVideo" component={Lesson} durationInFrames={180} fps={30} width={1280} height={720}/>;
registerRoot(Root);
