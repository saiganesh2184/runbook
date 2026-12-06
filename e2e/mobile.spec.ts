import { expect, test } from '@playwright/test';

test('mobile layout: bottom navigation, drawer and readable today page', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-08T08:00:00+05:30'));
  await page.goto('/#/');
  const bottom = page.locator('nav.fixed');
  await expect(bottom).toBeVisible();
  await expect(bottom.getByText('Today')).toBeVisible();
  await page.screenshot({ path: 'e2e/.results/overview-mobile.png', fullPage: true });

  await bottom.getByText('Today').click();
  await expect(page).toHaveURL(/#\/today/);
  await page.screenshot({ path: 'e2e/.results/today-mobile.png', fullPage: true });

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('link', { name: 'My roadmap' }).click();
  await expect(page).toHaveURL(/#\/roadmap/);

  // nothing should overflow horizontally
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
