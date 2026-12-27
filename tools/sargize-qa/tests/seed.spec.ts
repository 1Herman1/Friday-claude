import { test, expect, go, runMode } from '../lib/browser.mjs';
// Official Test Agents must reuse the route guard and isolated data from this seed.
test('seed: безопасный localhost с подставным API', async ({ page, qa }) => {
  test.skip(runMode !== 'fixture', 'BLOCKED: Agent exploration must use fixture mode');
  await go(page, 'procedures');
  await expect(page.locator('#list')).toBeVisible();
  expect(qa.violations).toEqual([]);
});
