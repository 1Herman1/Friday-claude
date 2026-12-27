import { FIXTURE_ID,UNKNOWN_ID,CLOSED_ID,APPROX_ID,FOREIGN_ID,HASH,HASH_CLOSED } from './contract.mjs';
const future=()=>new Date(Date.now()+36*3600000).toISOString();
const item=(qty,unit,price,total,charValue,line)=>({name:'Тестовое средство',code:'TEST',qty,unit,price,total,characteristics:[{name:'Фасовка',value:charValue,unit:'',source:{file:'Тестовая спецификация.txt',hash:HASH,line}}],sources:[{file:'Тестовая спецификация.txt',hash:HASH,line}]});
export const procurement={schema:2,version:HASH,status:'extracted',items:[item(12,'шт',10000,120000,'500 мл',5),item(4,'шт',30000,120000,'5 л',8)],warnings:[]};
function row(id,overrides={}){
  const base={reg:id,title:'Тестовая поставка',buyer:'Тестовый заказчик',source:'Тестовый источник',place:'Москва',group:'Услуги',amount:240000,currency:'RUB',deadline:future(),stage:'Приём заявок',assessment:'Кандидат',documentCheck:{status:'pending'},triage:{phase:'inbox',favorite:false,archive:''},history:[],log:[]};
  return {...base,...overrides};
}
export function freshBoard(){
  const primary=row(FIXTURE_ID,{title:'Закупка тестовых средств',documentCheck:{status:'ready',reason:'Тестовая разовая поставка'},originals:[{hash:HASH,name:'Тестовая спецификация.txt'}],analysisV2:{sections:Array.from({length:10},(_,i)=>'Тестовый раздел '+(i+1))},localReport:{model:'Sargize JS',version:HASH,sections:[{title:'Состав закупки',text:'Тестовые позиции'}],coverage:{files:[{name:'Тестовая спецификация.txt'}],tech:true,contract:true,partial:0,unread:0}}});
  return {role:'owner',actor:'Тестовый пользователь',storage:true,rows:[primary,row(UNKNOWN_ID,{amount:null,title:'Тест неизвестной цены'}),row(CLOSED_ID,{stage:'Приём закрыт',originals:[{hash:HASH_CLOSED,name:'Архив тест.txt'}]}),row(APPROX_ID,{amountApprox:true}),row(FOREIGN_ID,{place:'Омская область',area:'Омская область'})],settings:{region:'Москва и Московская область',budgetMin:100000,budgetMax:350000,activeOnly:true,oneOffOnly:true,deadlineHours:48,sources:[]},runs:{}};
}
