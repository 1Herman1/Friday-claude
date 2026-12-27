import { test,expect,go,findCard,cardFor,runMode } from '../lib/browser.mjs';
import { FIXTURE_ID } from '../lib/contract.mjs';
test('manager-expert: воронка, смена этапа, сохранение после reload, архив и возврат',async({page,qa})=>{
  test.skip(runMode!=='fixture','BLOCKED: изменения проверяются только на подставном API localhost');
  await go(page,'procedures');let card=await findCard(page,FIXTURE_ID);
  await test.step('Переносит закупку в рабочую воронку, не меняя другие',async()=>{
    await card.getByRole('button',{name:'В работу',exact:true}).click();
    await expect.poll(()=>qa.board.rows[0].triage.phase).toBe('interest');
    await expect(card.getByText('В воронке · Интересно')).toBeVisible();
    expect(qa.board.rows.slice(1).every(r=>r.triage.phase==='inbox')).toBe(true);
  });
  await test.step('Меняет этап в рабочем списке',async()=>{
    await go(page,'funnel');
    await page.getByRole('button',{name:'Список в работе',exact:true}).click();
    card=cardFor(page,FIXTURE_ID);await expect(card).toHaveCount(1);
    await card.locator('summary').first().click();await expect(card).toHaveAttribute('open','');
    await card.getByRole('combobox',{name:new RegExp('Этап закупки '+FIXTURE_ID)}).selectOption('pricing');
    await expect.poll(()=>qa.board.rows[0].triage.phase).toBe('pricing');
    await page.reload();await expect(page.locator('#page-load')).toBeEmpty();
    await page.getByRole('button',{name:'Список в работе',exact:true}).click();
    card=cardFor(page,FIXTURE_ID);await expect(card).toHaveCount(1);
    await card.locator('summary').first().click();await expect(card).toHaveAttribute('open','');
    await expect(card.getByRole('combobox',{name:new RegExp('Этап закупки '+FIXTURE_ID)})).toHaveValue('pricing');
  });
  await test.step('Архивирует и возвращает запись, не теряя исходные файлы',async()=>{
    card=cardFor(page,FIXTURE_ID);
    await card.getByRole('button',{name:'В архив',exact:true}).click();
    await expect.poll(()=>qa.board.rows[0].triage.archive).toBe('manual');
    await page.locator('#choiceNotice').getByRole('button',{name:'Отменить'}).click();
    await expect.poll(()=>qa.board.rows[0].triage.archive).toBe('');
    expect(qa.board.rows[0].originals).toHaveLength(1);
  });
});
