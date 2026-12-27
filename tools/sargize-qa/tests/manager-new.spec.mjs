import { test,expect,findCard,go,assertItems } from '../lib/browser.mjs';
test('manager-new: находит точную закупку, видит состав, открывает оригинал и копирует отчёт',async({page,context,qa})=>{
  test.skip(!qa.specimen,'BLOCKED: настройте SARGIZE_QA_EXPECTED_ITEMS');
  await test.step('Обзор → реестр',async()=>{
    await go(page);await expect(page.locator('#headline')).toBeVisible();
    await page.locator('nav a[href="#procedures"],nav a[href="/#procedures"]').first().click();
    await expect(page.locator('#search')).toBeVisible();
  });
  const card=await findCard(page,qa.specimen.number);
  await test.step('Открывает точную карточку и сверяет спецификацию',async()=>{
    await card.locator('summary').first().click();await assertItems(card,qa.specimen);
  });
  await test.step('Вложения доступны из нужной карточки',async()=>{
    const file=card.locator('a[href^="/api/file/"]').first();
    await expect(file).toBeVisible();await expect(file).toHaveAttribute('href',/^\/api\/file\/[a-f0-9]{64}$/);
  });
  await test.step('Копирует текст с составом закупки',async()=>{
    await context.grantPermissions(['clipboard-read','clipboard-write']);
    await card.getByRole('button',{name:'Скопировать',exact:true}).click();
    await expect(page.locator('#toast')).toContainText(/Отчёт скопирован|Выделен готовый отчёт/);
    const fallback=card.locator('[data-report-copy-fallback]');
    const copied=await fallback.count()?await fallback.inputValue():await page.evaluate(()=>navigator.clipboard.readText());
    expect(copied.includes(qa.specimen.number),'Номер есть в экспорте').toBe(true);
    expect(copied.includes('Состав закупки'),'Состав есть в экспорте').toBe(true);
    for(const entry of qa.specimen.rows)expect(copied.includes(entry.name),'Наименование позиции есть в экспорте').toBe(true);
  });
});
