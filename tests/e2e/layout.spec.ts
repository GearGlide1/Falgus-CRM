import { test, expect } from '@playwright/test';

for (const width of [360, 1024, 1440]) {
  test(`layout and admin navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Admin team' }).click();
    await page.waitForURL('**/home');
    await expect(page.getByRole('heading', { name: 'Orders' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `tests/dashboard-${width}.png`, fullPage: true });

    if (width === 360) {
      await page.getByRole('button', { name: 'More', exact: true }).click();
    }
    await page.getByRole('link', { name: 'Reports', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Reports and exports' })).toBeVisible();
  });
}

test('dark theme toggle and no PWA service worker registration', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Admin team' }).click();
  await page.waitForURL('**/home');
  await page.getByRole('button', { name: 'Dark theme' }).click();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  await page.screenshot({ path: 'tests/dashboard-1440-dark.png', fullPage: true });
  const swCount = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return 0;
    return (await navigator.serviceWorker.getRegistrations()).length;
  });
  expect(swCount).toBe(0);
});
