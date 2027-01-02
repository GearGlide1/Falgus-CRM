import { test, expect } from '@playwright/test';
import { installFixture, installManyInvoicesFixture } from './fixture';

test.beforeEach(async ({ page }) => {
  await installFixture(page);
});

async function login(page: import('@playwright/test').Page, role = 'Ops') {
  await page.goto(role === 'Admin' ? '/login/admin' : '/login/staff');
  if (role === 'Ops') await page.getByRole('tab', { name: 'Operations', exact: true }).click();
  const mobile = role === 'Sales' ? '9999900001' : role === 'Ops' ? '9999900002' : '9999900003';
  await page.getByLabel('Mobile number', { exact: true }).fill(mobile);
  await page.getByLabel('Password', { exact: true }).fill(`${mobile}@falgus`);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
}

test('approve edited values, verify no gate-pass/cancel controls, and return Ops home on pickup', async ({ page }) => {
  await login(page);
  // Ops only sees Requested & Approved orders (Picked up Rajeshwari Verma is archived for Ops)
  await expect(page.getByRole('link', { name: /Rajeshwari Verma/ })).toHaveCount(0);
  await page.getByRole('link', { name: /Rameshwar Yadav/ }).click();
  await page.getByLabel('Approved quantity (kg)').fill('0');
  const approve = page.getByRole('button', { name: 'Approve order', exact: true }).first();
  await approve.scrollIntoViewIfNeeded();
  await expect(approve).toBeInViewport();
  await approve.click();
  await expect(page.locator('#ord-approved-kg')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Approved quantity (kg)').fill('500');
  await page.getByLabel('Remarks', { exact: true }).fill('Reviewed on mobile');
  await approve.click();
  await expect(page).toHaveURL(/\/order\//);
  await expect(page.getByText('Reviewed on mobile', { exact: true })).toBeVisible();
  await expect(page.locator('.ticket-token')).toHaveText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await expect(page.locator('.money-row').first()).toContainText('6,000');

  // Change 6 & 7: removed controls must never appear
  await expect(page.getByRole('button', { name: /Replace gate pass/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Revoke gate pass/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Cancel order/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reject order', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Mark picked up', exact: true }).click();
  await page.getByLabel('Loaded weight (kg)').fill('625');
  await expect(page.getByRole('button', { name: 'Confirm pickup' })).toBeDisabled();
  await expect(page.getByRole('dialog').getByText(/Admin override required/)).toBeVisible();

  // Valid pickup returns Ops to /home and removes the order from Ops list
  await page.getByLabel('Loaded weight (kg)').fill('500');
  await page.getByLabel('Reason for credit release').fill('Credit approved');
  await page.getByRole('button', { name: 'Confirm pickup' }).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('link', { name: /Rameshwar Yadav/ })).toHaveCount(0);
});

test('Ops cannot reach Farmers, Payments, or Price pages via nav or direct URL', async ({ page }) => {
  await login(page, 'Ops');
  const bottomNav = page.locator('.bottom-nav');
  await expect(bottomNav.getByRole('link', { name: 'Farmers' })).toHaveCount(0);
  await expect(bottomNav.getByRole('link', { name: 'Payments' })).toHaveCount(0);
  await expect(bottomNav.getByRole('link', { name: 'Price' })).toHaveCount(0);
  await expect(bottomNav.getByRole('button', { name: 'More' })).toHaveCount(0);

  for (const blocked of ['/farmers', '/add-farmer', '/payments', '/price', '/home/invoices']) {
    await page.goto(blocked);
    await expect(page.getByText('Access restricted', { exact: true })).toBeVisible();
  }
});

test('Admin sees closed-record treatment on Picked up order and Open Record is read-only', async ({ page }) => {
  await login(page, 'Admin');
  await page.getByRole('link', { name: /Rajeshwari Verma/ }).click();
  await expect(page.getByText('Closed record', { exact: true })).toBeVisible();
  await expect(page.locator('#ord-approved-kg')).toHaveCount(0);

  await page.getByRole('button', { name: 'Open Record', exact: true }).click();
  await expect(page.getByText('Historical record opened (read-only)', { exact: true })).toBeVisible();
  await expect(page.locator('#ord-approved-kg')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save details' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add vehicle details' })).toHaveCount(0);
  // Still Picked up
  await expect(page.locator('.order-header-meta')).toContainText('Picked up');
});

test('public invoice page loads without login, downloads PDF, and handles invalid/expired tokens', async ({ page }) => {
  await page.goto('/i/fixture-public-token');
  await expect(page.getByRole('heading', { name: 'INV-00001' })).toBeVisible();
  await expect(page.getByText('PAID IN FULL', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('INV-00001.pdf');

  await page.goto('/i/expired-token');
  await expect(page.getByText('Invoice link expired', { exact: true })).toBeVisible();

  await page.goto('/i/bad-token');
  await expect(page.getByText('Invoice unavailable', { exact: true })).toBeVisible();
});

test('farmer validation is inline and duplicate mobile is explicit', async ({ page }) => {
  await login(page, 'Sales');
  await page.goto('/add-farmer');
  await page.getByRole('button', { name: 'Save farmer' }).click();
  await expect(page.locator('#af-village')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Farmer name').fill('New farmer');
  await page.getByLabel('Mobile number').fill('abc123');
  await page.getByLabel('Village', { exact: true }).fill('Village');
  await page.getByRole('button', { name: 'Save farmer' }).click();
  await expect(page.getByText('Enter a 10-digit mobile number', { exact: true })).toBeVisible();
  await page.getByLabel('Mobile number').fill('0000000101');
  await page.getByRole('button', { name: 'Save farmer' }).click();
  await expect(page.getByText('This mobile number is already registered.', { exact: false })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open that farmer' })).toBeVisible();
  await expect(page).toHaveURL(/add-farmer/);
});

test('wizard rejects out-of-range totals and browser Back preserves dirty work', async ({ page }) => {
  await login(page, 'Sales');
  await page.getByRole('link', { name: 'New order', exact: true }).click();
  await page.getByLabel('Farmer', { exact: true }).selectOption({ label: 'Rameshwar Yadav · Kishanpur' });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByLabel('Quantity (kg)').fill('100001');
  await expect(page.locator('.money-due')).toHaveText('—');
  await page.getByRole('button', { name: 'Submit order' }).click();
  await expect(page.locator('#order-kg')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Quantity (kg)').fill('500');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.goBack();
  await expect(page).toHaveURL(/\/new/);
  await expect(page.getByLabel('Quantity (kg)')).toHaveValue('500');
});

for (const viewport of [
  { width: 320, height: 640 },
  { width: 360, height: 640 },
  { width: 400, height: 800 },
  { width: 640, height: 360 },
]) {
  test(`scanner remains square and clear of nav at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await login(page);
    await page.goto('/gate');
    await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#345';
      ctx.fillRect(0, 0, 1280, 720);
      navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(10);
    });
    await page.getByRole('button', { name: 'Scan QR', exact: true }).click();
    await expect(page.locator('.gate-scanner-stage')).toBeVisible();
    const frame = await page.locator('.gate-scan-frame').boundingBox();
    const nav = await page.locator('.bottom-nav').boundingBox();
    expect(frame).not.toBeNull();
    expect(Math.abs(frame!.width - frame!.height)).toBeLessThan(1);
    if (nav) expect(frame!.y + frame!.height).toBeLessThanOrEqual(nav.y);
    await expect(page.getByRole('button', { name: 'Stop camera', exact: true }).last()).toBeInViewport();
    await page.getByRole('button', { name: 'Stop camera', exact: true }).last().click();
    await expect(page.getByLabel('Gate token')).toBeVisible();
  });
}

test('camera failure is actionable and invoice explains weight and settlement', async ({ page }) => {
  await login(page, 'Admin');
  await page.goto('/gate');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('raw device error', 'NotFoundError');
    };
  });
  await page.getByRole('button', { name: 'Scan QR', exact: true }).click();
  await expect(page.getByText('No camera found on this device. Type the gate token instead.')).toBeVisible();
  await expect(page.getByText('Camera off', { exact: true })).toBeVisible();
  await page.goto('/home');
  await page.getByRole('link', { name: /Rajeshwari Verma/ }).click();
  await page.getByRole('link', { name: 'View invoice', exact: true }).click();
  await expect(page.getByText('PAID IN FULL', { exact: true })).toBeVisible();
  await expect(page.getByText('Billed quantity: 300 kg', { exact: true })).toBeVisible();
  await expect(page.getByText(/Loaded: 302 kg/)).toBeVisible();
  await expect(page.locator('.invoice-summary-balance')).toContainText('Balance due');
});

test('mobile pages fit, profile action clears nav, and reloads retain the session', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await login(page, 'Admin');
  for (const path of ['home', 'home/invoices', 'farmers', 'payments', 'price', 'profile', 'team', 'settings', 'reports', 'activity', 'gate']) {
    await page.goto('/' + path);
    await expect(page.locator('main')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (path === 'profile') {
      const button = await page.locator('main').getByRole('button', { name: 'Log out', exact: true }).boundingBox();
      const nav = await page.locator('.bottom-nav').boundingBox();
      expect(button!.y + button!.height).toBeLessThanOrEqual(nav!.y - 12);
    }
    if (path === 'settings') {
      await expect(page.getByText('Choose file', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Reset logo', exact: true })).toHaveCount(0);
    }
  }
  for (let n = 0; n < 3; n++) {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Gate check', exact: true })).toBeVisible();
  }
});

test('Admin Sales Invoices supports reload, selection across pagination, filtering, and exports on desktop and dark mode', async ({ page }) => {
  await installManyInvoicesFixture(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, 'Admin');

  // Switch to Sales Invoices tab
  await expect(page.getByRole('link', { name: 'New order', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sales Invoices', exact: true }).click();
  await expect(page).toHaveURL(/\/home\/invoices$/);
  await expect(page.getByRole('link', { name: 'New order', exact: true })).toHaveCount(0);

  // Reload preserves module
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sales Invoices', exact: true })).toBeVisible();

  // Select all selects ENTIRE filtered dataset (12), not just page 1 (10)
  const selectAll = page.locator('thead input[type="checkbox"]');
  await selectAll.check();
  await expect(page.getByText('12 of 12 selected')).toBeVisible();

  // Survives pagination
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('12 of 12 selected')).toBeVisible();

  // Unchecking one checkbox does NOT navigate and sets indeterminate state
  await page.locator('tbody input[type="checkbox"]').first().uncheck();
  await expect(page).toHaveURL(/\/home\/invoices$/);
  await expect(page.getByText('11 of 12 selected')).toBeVisible();
  expect(await selectAll.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true);

  // Changing filter clears selection
  await page.getByLabel('Status', { exact: true }).selectOption('Paid');
  await expect(page.getByText(/selected/)).toHaveCount(0);

  // Export triggers attachment download
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export Excel/ }).click();
  expect((await download).suggestedFilename()).toMatch(/sales-invoices-.*\.xlsx$/);

  // Dark mode + desktop sidebar check (no overflow)
  await page.getByRole('button', { name: 'Dark theme' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('startup module failure displays a recovery panel', async ({ page }) => {
  await page.route((url) => url.pathname === '/src/main.tsx', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The app could not load' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload / फिर लोड करें' })).toBeVisible();
});

test('Hindi dates and public permission guidance are localized', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('language', 'hi'));
  await page.goto('/gate');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('raw denied', 'NotAllowedError');
    };
  });
  await page.getByRole('button', { name: 'QR स्कैन', exact: true }).click();
  await expect(page.getByText('कैमरे की अनुमति बंद है। इस साइट को कैमरे की अनुमति दें या गेट टोकन दर्ज करें।')).toBeVisible();
});

test('invoice PDF downloads through the API and WhatsApp uses the public /i/:token URL', async ({ page }) => {
  await login(page, 'Admin');
  await page.getByRole('link', { name: /Rajeshwari Verma/ }).click();
  const share = page.getByRole('link', { name: 'Share on WhatsApp', exact: true });
  expect(decodeURIComponent((await share.getAttribute('href'))!)).toContain(
    'http://127.0.0.1:5174/i/fixture-public-token',
  );
  await page.getByRole('link', { name: 'View invoice', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('INV-00001.pdf');
});

test('logout clears the signed-in screen even if the API is unreachable', async ({ page }) => {
  await login(page, 'Admin');
  await page.goto('/profile');
  await page.route('**/api/auth/logout', (route) => route.abort());
  await page.locator('main').getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to Falgu CRM' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('falgus_auth_token'))).toBeNull();
});
