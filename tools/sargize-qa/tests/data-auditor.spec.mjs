import {test,expect,openCard,go,findCard,runMode,assertItems} from '../lib/browser.mjs';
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
  await go(page,'documents-archive');await expect(page.locator('#list details.tender')).toHaveCount(1);
  await expect(page.locator('#list details.tender')).toHaveAttribute('data-id',CLOSED_ID);
});
