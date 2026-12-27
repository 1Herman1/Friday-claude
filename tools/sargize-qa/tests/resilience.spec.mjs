import {test,expect,go,findCard,runMode,openCard} from '../lib/browser.mjs';
import { FIXTURE_ID } from '../lib/contract.mjs';
for(const failure of [403,429,503,'timeout']){
  test('resilience: '+failure+' — сбой не считается успешным переносом; повтор после восстановления',async({page,qa})=>{
    test.skip(runMode!=='fixture','BLOCKED: инъекции ошибок только в подставном API');
    if(failure==='timeout')qa.setTimeout(true);else qa.setFailure(failure);
    await go(page,'procedures');let card=await findCard(page,FIXTURE_ID);
    await card.getByRole('button',{name:'В работу',exact:true}).click();
    await expect(page.locator('#choiceNotice')).toContainText('Не удалось сохранить выбор');
    expect(qa.board.rows[0].triage.phase).toBe('inbox');
    await expect(card.getByRole('button',{name:'В работу',exact:true})).toBeVisible();
    qa.setTimeout(false);qa.setFailure(0);
    await card.getByRole('button',{name:'В работу',exact:true}).click();
    await expect.poll(()=>qa.board.rows[0].triage.phase).toBe('interest');
    expect(qa.board.rows.filter(r=>r.reg===FIXTURE_ID)).toHaveLength(1);
  });
}
test('resilience: ошибка загрузки состава не маскируется статусом готового отчёта',async({page,qa})=>{
  test.skip(runMode!=='fixture','BLOCKED: инъекция ошибок только в подставном API');
  qa.setItemFailure(503);
  const card=await openCard(page,FIXTURE_ID);
  await expect(card.locator('[data-procurement-items]')).toBeVisible();
  await expect(card.locator('[data-procurement-items]')).toHaveAttribute('data-procurement-status','error');
  await expect(card.locator('[data-procurement-items]')).toContainText('Не удалось получить состав');
  await expect(card.locator('[data-procurement-item]')).toHaveCount(0);
  qa.setItemFailure(0);
  await card.locator('[data-procurement-items]').getByRole('button',{name:'Повторить'}).click();
  await expect(card.locator('[data-procurement-items]')).toHaveAttribute('data-procurement-status','extracted');
  await expect(card.locator('[data-procurement-item]')).toHaveCount(2);
});
