import {test,expect,openCard,go,findCard,runMode,assertItems} from '../lib/browser.mjs';
import { procurement } from '../lib/fixtures.mjs';
import { UNKNOWN_ID,CLOSED_ID,APPROX_ID,FIXTURE_ID,FOREIGN_ID } from '../lib/contract.mjs';
test('data-auditor: полные позиции и количество по спецификации, одинаковые наименования не сливаются',async({page,qa})=>{
  test.skip(!qa.specimen,'BLOCKED: настройте SARGIZE_QA_EXPECTED_ITEMS');
  await assertItems(await openCard(page,qa.specimen.number),qa.specimen);
});
test('data-auditor: счётчики, неизвестная цена, архив, дедупликация (fixture)',async({page,qa})=>{
  test.skip(runMode!=='fixture','BLOCKED: граничные данные на подставном API');
  await go(page,'procedures');
  await expect(page.locator('#list details.tender')).toHaveCount(5);
  await expect(page.locator('#count')).toContainText('5 из 5');
  const ids=await page.locator('#list details.tender').evaluateAll(nodes=>nodes.map(n=>n.dataset.id));
  expect(new Set(ids).size).toBe(ids.length);
  await expect((await findCard(page,UNKNOWN_ID)).locator('summary')).toContainText('Цена не подтверждена');
  await expect((await findCard(page,APPROX_ID)).locator('summary')).toContainText('Ориентир');
  await expect((await findCard(page,FOREIGN_ID)).locator('summary')).toContainText('Вне профиля');
  await go(page,'documents');await expect(page.locator('#list details.tender')).toHaveCount(1);
  await expect(page.locator('#list details.tender')).toHaveAttribute('data-id',FIXTURE_ID);
  await page.locator('#docFilters').getByRole('button',{name:'Архив с файлами · 1',exact:true}).click();await expect(page.locator('#list details.tender')).toHaveCount(1);
  await expect(page.locator('#list details.tender')).toHaveAttribute('data-id',CLOSED_ID);
});

test('data-auditor: цены позиций и сумма сохраняют валюту карточки (fixture)',async({page,qa})=>{
  test.skip(runMode!=='fixture','BLOCKED: синтетическая иностранная валюта');
  qa.board.rows.find(r=>r.reg===FIXTURE_ID).currency='EUR';
  const card=await openCard(page,FIXTURE_ID);
  const section=card.locator('[data-procurement-items]');
  await expect(section).toHaveAttribute('data-procurement-status','extracted');
  await expect(section.locator('[data-procurement-item]').first()).toContainText(/Цена за единицу:\s*10[\s\u00a0\u202f]?000 EUR/);
  await expect(section.locator('.procurement-total')).toContainText(/240[\s\u00a0\u202f]?000 EUR/);
  await expect(section).toContainText('Валюта цен взята из карточки: EUR');
  await expect(section).not.toContainText('₽');
});
test('data-auditor: противоречие в составе не маскируется зелёным статусом (fixture)',async({page,qa})=>{
  test.skip(runMode!=='fixture','BLOCKED: синтетическое противоречие');
  const row=qa.board.rows.find(r=>r.reg===FIXTURE_ID);
  row.assessment='Подходит';
  row.localReport.procurement={...procurement,warnings:['Позиция 1: цена не совпадает с указанной в спецификации.']};
  const card=await openCard(page,FIXTURE_ID);
  await expect(card.locator('summary').first()).toContainText('Уточнить');
  await expect(card.locator('[data-procurement-items]')).toContainText('Требует сверки с оригиналами');
  await expect(card.locator('.brief-decision')).toContainText('Позиции требуют сверки с оригиналами');
  expect(row.assessment).toBe('Подходит');
  expect(row.triage.phase).toBe('inbox');
});
test('data-auditor: фильтр даты совпадает с календарным днём МСК (fixture)',async({page,qa})=>{
  test.skip(runMode!=='fixture','BLOCKED: синтетическая дата возле полуночи UTC');
  qa.board.rows.find(r=>r.reg===FIXTURE_ID).deadline='2030-04-04T22:30:00Z';
  await go(page,'procedures');await findCard(page,FIXTURE_ID);
  await page.getByRole('button',{name:'Фильтры',exact:true}).click();
  await page.locator('#from').fill('2030-04-05');
  await page.locator('#until').fill('2030-04-05');
  await expect(page.locator('#list details.tender')).toHaveCount(1);
  await expect(page.locator('#list details.tender')).toHaveAttribute('data-id',FIXTURE_ID);
  await page.locator('#from').fill('2030-04-04');
  await page.locator('#until').fill('2030-04-04');
  await expect(page.locator('#list details.tender')).toHaveCount(0);
});
