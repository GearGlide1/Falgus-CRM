import { test, expect } from '@playwright/test';

test('phone: farmer → order → approval → payment → pickup → invoice', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Sales team' }).click();
  await page.waitForURL('**/home');

  await page.goto('/add-farmer');
  await page.getByLabel('Farmer name').fill('E2E Sample Farmer With Long Name');
  await page.getByLabel('Mobile number').fill('0000000777');
  await page.getByLabel('Village', { exact: true }).fill('Test village');
  await page.getByRole('button', { name: 'Save farmer' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Sample Farmer With Long Name' })).toBeVisible();

  await page.goto('/new');
  await page.getByRole('combobox', { name: 'Farmer', exact: true }).selectOption({
    label: 'E2E Sample Farmer With Long Name · Test village',
  });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Quantity (kg)').fill('100');
  await page.getByRole('button', { name: 'Submit order' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'E2E Sample Farmer With Long Name' })).toBeVisible();
  const orderUrl = page.url();

  // Log out (top bar icon button)
  await page.getByRole('button', { name: 'Log out', exact: true }).first().click();
  await page.getByRole('button', { name: 'Ops team' }).click();
  await page.waitForURL('**/home');

  await page.goto(orderUrl);
  await page.getByRole('link', { name: 'Review order', exact: true }).first().click();
  await page.getByRole('button', { name: 'Approve order' }).click();
  await expect(page.getByText('Show this pass at the gate')).toBeVisible();

  await page.getByRole('link', { name: 'Record payment', exact: true }).click();
  await page.getByRole('button', { name: 'Save payment' }).click();
  await expect(page.getByRole('link', { name: 'Record payment', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Mark picked up' }).click();
  await page.getByRole('button', { name: 'Confirm pickup' }).click();

  await page.getByRole('link', { name: 'View invoice' }).click();
  await expect(page.getByRole('heading', { name: /Invoice/i })).toBeVisible();
  await expect(page.getByText('DEMO', { exact: true }).last()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'tests/phone-invoice.png', fullPage: true });
});
