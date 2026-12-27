import {test,expect,openCard} from '../lib/browser.mjs';
for(const viewport of [{width:1440,height:900},{width:834,height:1112},{width:390,height:844}]){
  test('ux-a11y: '+viewport.width+'×'+viewport.height+' — отчёт читается и доступен с клавиатуры',async({page,qa})=>{
    test.skip(!qa.specimen,'BLOCKED: настройте SARGIZE_QA_EXPECTED_ITEMS');
    await page.setViewportSize(viewport);await page.emulateMedia({reducedMotion:'reduce'});
    const card=await openCard(page,qa.specimen.number);
    await expect(card.locator('[data-procurement-items]')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})).then(x=>x.scroll<=x.w+2)).toBe(true);
    const summary=card.locator('summary').first();await summary.focus();await expect(summary).toBeFocused();
    await page.keyboard.press('Enter');await expect(card).not.toHaveAttribute('open','');
    await summary.focus();await page.keyboard.press('Enter');await expect(card).toHaveAttribute('open','');
  });
}
