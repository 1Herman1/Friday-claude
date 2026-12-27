import { readFileSync } from 'node:fs';
export const FIXTURE_ID = '1000000000000000001';
export const UNKNOWN_ID = '1000000000000000002';
export const CLOSED_ID = '1000000000000000003';
export const APPROX_ID = '1000000000000000004';
export const FOREIGN_ID = '1000000000000000005';
export const HASH = 'a'.repeat(64);
export const HASH_CLOSED = 'b'.repeat(64);
export const ROLES = [
  { id: 'manager-new', role: 'Новый менеджер', tasks: ['Найти закупку', 'Проверить позиции и файлы', 'Скопировать отчёт'], severity: 'high' },
  { id: 'manager-expert', role: 'Опытный менеджер', tasks: ['Перенести в воронку', 'Поменять этап', 'Перезагрузить', 'Архивировать и восстановить'], severity: 'high' },
  { id: 'ux-a11y', role: 'Пользователь мобильного и клавиатуры', tasks: ['Открыть отчёт в трёх размерах', 'Навигация клавиатурой', 'Проверить overflow'], severity: 'medium' },
  { id: 'data-auditor', role: 'Аудитор данных', tasks: ['Сверить состав', 'Сверить счётчики', 'Отделить закрытые закупки', 'Не превращать неизвестную цену в ноль'], severity: 'critical' },
  { id: 'resilience', role: 'Пользователь при отказе сервиса', tasks: ['403/429/503/тайм-аут', 'Проверить отсутствие ложного успеха', 'Повторить после восстановления'], severity: 'critical' },
];
export function mode(env) {
  const value = env.SARGIZE_QA_MODE || 'readonly';
  if (!['readonly','fixture'].includes(value)) throw new Error('SARGIZE_QA_MODE: readonly или fixture');
  return value;
}
export function targetURL(env) {
  if (!env.SARGIZE_QA_TARGET_URL) return null;
  const url = new URL(env.SARGIZE_QA_TARGET_URL);
  if (!['https:','http:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/'||url.search||url.hash) throw new Error('Укажите origin без токенов, путей и параметров.');
  if(mode(env)==='fixture' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('Мутации с подставным API разрешены только на loopback-стенде.');
  if(mode(env)==='readonly' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&url.protocol!=='https:')throw new Error('Для удалённого readonly требуется HTTPS.');
  return url;
}
export function isSafeRead(method) { return ['GET','HEAD','OPTIONS'].includes(method); }
export function expectedItems(env) {
  if (mode(env)==='fixture') return {number:FIXTURE_ID,count:2,rows:[{name:'Тестовое средство',quantity:'12',contains:['500 мл']},{name:'Тестовое средство',quantity:'4',contains:['5 л']}]};
  if (!env.SARGIZE_QA_EXPECTED_ITEMS) return null;
  const spec = JSON.parse(readFileSync(env.SARGIZE_QA_EXPECTED_ITEMS,'utf8'));
  if(!/^\d{8,25}$/.test(spec.number)||!Number.isInteger(spec.count)||spec.count<=0||!Array.isArray(spec.rows)||spec.rows.length!==spec.count||spec.rows.some(r=>typeof r.name!=='string'||!r.name.trim()||typeof r.quantity!=='string'||!r.quantity.trim()||!Array.isArray(r.contains)||r.contains.some(s=>typeof s!=='string'||!s.trim())))throw new Error('Ожидается private JSON: number, count, rows[{name,quantity,contains}].');
  return spec;
}
