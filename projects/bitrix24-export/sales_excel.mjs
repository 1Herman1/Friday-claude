import { Workbook, SpreadsheetFile } from '@oai/artifact-tool';
import fs from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

process.umask(0o077);
const folder = process.argv[2] || fileURLToPath(new URL('./data/', import.meta.url));
const db = new DatabaseSync(path.join(folder, 'sales.sqlite3'), { readOnly: true });
const host = db.prepare('select domain from portal').get().domain;
const workbook = Workbook.create();
const card = (type,id) => id ? 'https://' + host + '/crm/' + type + '/details/' + id + '/' : '';
const multiline = x => JSON.parse(x || '[]').join('\n');
const protect = x => typeof x === 'string' && /^[\s]*[=@-]/.test(x) ? '’'+x : x;
function table(name, headers, rows, widths, tableId) {
  if(rows.length > 1048575) throw Error('Превышено число строк Excel');
  const sheet = workbook.worksheets.add(name);
  sheet.showGridLines = false;
  const last = String.fromCharCode(64+headers.length);
  const end = rows.length+1;
  sheet.getRange('A1:'+last+'1').values=[headers];
  for(let offset=0;offset<rows.length;offset+=500) {
    const group = rows.slice(offset,offset+500);
    sheet.getRange('A'+(offset+2)+':'+last+(offset+group.length+1)).values=
      group.map(r=>r.map(protect));
  }
  if(rows.length) {
    const tbl = sheet.tables.add('A1:'+last+end,true,tableId);
    tbl.style='TableStyleLight1';
    tbl.showFilterButton=true;
    tbl.showBandedRows=true;
    sheet.getRange('A2:'+last+end).format={verticalAlignment:'top',wrapText:true,rowHeight:72};
  }
  widths.forEach((v,i)=>{
    const col=String.fromCharCode(i+65);
    sheet.getRange(col+'1:'+col+end).format.columnWidth=v;
  });
  sheet.getRange('A1:'+last+'1').format={fill:'#1C5869',font:{bold:true,color:'#FFFFFF'},
    verticalAlignment:'center',wrapText:true,rowHeight:30};
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(1);
}
function fragments(rows) {
  const segments=[];
  for(const [body,...rest] of rows){
    const words=Array.from(body || '');
    for(let i=0;i<Math.max(1,words.length);i+=12000)
      segments.push([...rest,1+i/12000,words.slice(i,i+12000).join('')]);
  }
  return segments;
}
const contacts=db.prepare('SELECT * FROM address_book ORDER BY id').all();
const deals=db.prepare(`SELECT s.*, f.title AS company_name, h.count AS total, h.checked,
    (SELECT COUNT(*) FROM discussion t WHERE t.deal=s.id) as present
    FROM sales s JOIN history_status h ON s.id=h.deal AND s.changed=h.changed
    LEFT JOIN firms f ON f.id=s.company ORDER BY s.id`).all();
if(!deals.length||deals.length!==db.prepare('SELECT COUNT(*) AS n FROM sales').get().n ||
  deals.some(d=>d.present!==d.total))throw Error('Снимок в процессе обновления. Завершите сбор.');
const links = db.prepare(`SELECT m.deal,m.person,s.funnel,s.stage,a.name FROM members m
    JOIN sales s ON m.deal=s.id LEFT JOIN address_book a ON a.id=m.person
    ORDER BY m.deal,m.person`).all();
const notes = db.prepare('SELECT * FROM discussion ORDER BY deal,created,id').all();
db.close();
table('Контакты',['Контакт','Телефоны','Электронная почта','Должность','ID контакта','Карточка'],
  contacts.map(c=>[c.name,multiline(c.phones),multiline(c.emails),c.job,c.id,card('contact',c.id)]),
  [33,27,42,30,18,53],'Sales_Contacts');
table('Сделки',['ID сделки','Воронка','Стадия','Сделка','Компания','Записей ленты','Проверка UTC','Ссылка'],
  deals.map(d=>[d.id,d.funnel,d.stage,d.title,d.company_name,d.total,d.checked,card('deal',d.id)]),
  [15,30,27,44,32,18,25,48],'Sales_Deals');
table('Связи',['ID контакта','ID сделки','Контакт','Воронка','Стадия','Доступ к полям контакта'],
  links.map(r=>[r.person,r.deal,r.name,r.funnel,r.stage,r.name===null?'Нужна проверка прав':'Получен']),
  [16,16,34,32,26,29],'Sales_Links');
const main=deals.filter(d=>d.main_comment).map(d=>[d.main_comment,d.id,'Поле сделки',null,null,null]);
const log=notes.map(n=>[n.body,n.deal,'Лента',n.id,n.created,n.author]);
table('Комментарии',['ID сделки','Источник','ID записи','Дата в CRM','ID автора','Часть','Исходный текст'],
  fragments([...main,...log]),[17,20,16,29,16,14,100],'Sales_Comments');
const file=await SpreadsheetFile.exportXlsx(workbook);
await file.save(path.join(folder,'sales.xlsx'));
