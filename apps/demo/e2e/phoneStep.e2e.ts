// What a visitor without AI Wallet is offered on a phone, in the connect window and in a module: Safari on an
// iPhone gets the AI Wallet app, another iPhone browser hands the page to Safari or to the app, Firefox for
// Android adds the wallet from Firefox Add-ons, and a web view on Android keeps the wallet's page. Chrome on
// Android uses the TensorPass app (androidLocalConnection.e2e.ts). A question sent before the hand over to Safari
// rides in the Safari link's fragment and comes back in Safari as a draft the visitor sends.

import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const IPHONE = devices['iPhone 15'];
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
  + 'CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1';
const APP_LINK = 'https://tensorpass.app/open?url=';
const ORIGIN = 'http://localhost:4615';
const DRAFT = 'Cancel my last order';

// Phones are emulated in Chromium, whatever browser the device list names.
const phone = (device: typeof IPHONE, userAgent = device.userAgent) => ({
  userAgent,
  viewport: device.viewport,
  deviceScaleFactor: device.deviceScaleFactor,
  isMobile: device.isMobile,
  hasTouch: device.hasTouch,
});

async function openConnectWindow(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Connect your AI' }).click();
  return page.getByRole('dialog', { name: 'Connect your AI' });
}

test.describe('Safari on an iPhone', () => {
  test.use(phone(IPHONE));

  test('the connect window offers the AI Wallet app', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(dialog.getByText('Use your AI on this device')).toBeVisible();
    const app = dialog.getByRole('link', { name: 'Get the TensorPass app' });
    await expect(app).toHaveAttribute('href', 'https://tensorpass.app/wallet?browser=safari');
    await expect(dialog.getByRole('link')).toHaveCount(1);
  });

  test('a hand over\'s question waits in the question box, and nothing asks it', async ({ page }) => {
    for (const module of ['inline', 'search']) {
      await page.goto(`/?module=${module}#aiconnect-draft=${encodeURIComponent(DRAFT)}`);
      const box = page.locator('textarea[name=question], input[type=search]').first();
      await expect(box).toHaveValue(DRAFT);
      expect(page.url()).toBe(`${ORIGIN}/?module=${module}`);
      await expect(page.locator('p, li, span').filter({ hasText: DRAFT })).toHaveCount(0);
    }
  });
});

test.describe('Safari on an iPad with a desktop user agent', () => {
  const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) '
    + 'Version/17.4 Safari/605.1.15';
  test.use(phone(devices['iPad Pro 11'], userAgent));

  test('the app install step uses copy that also fits iPad', async ({ page }) => {
    // Chromium emulation does not report the iPad's five touch points.
    await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    const dialog = await openConnectWindow(page);
    await expect(dialog.getByText('Use your AI on this device')).toBeVisible();
    await expect(dialog.getByText(/keeps your AI accounts on this device/)).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Get the TensorPass app' }))
      .toHaveAttribute('href', 'https://tensorpass.app/wallet?browser=safari');
  });
});

test.describe('Chrome on an iPhone with iOS 17', () => {
  test.use(phone(IPHONE, CHROME_IOS));

  test('the connect window opens the page in Safari or in AI Wallet, in the same tab', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(dialog.getByText('Continue in Safari or in AI Wallet')).toBeVisible();
    const safari = dialog.getByRole('link', { name: 'Open in Safari' });
    await expect(safari).toHaveAttribute('href', `x-safari-${ORIGIN}/`);
    await expect(safari).not.toHaveAttribute('target');
    const app = dialog.getByRole('link', { name: 'Open in AI Wallet' });
    await expect(app).toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(`${ORIGIN}/`)}`);
    await expect(app).not.toHaveAttribute('target');
  });

  test('a module offers the same two links in its language', async ({ page }) => {
    const address = `${ORIGIN}/?module=inline&lang=fr`;
    await page.goto(address);
    await expect(page.getByText('Continuez dans Safari ou dans AI Wallet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ouvrir dans Safari' }))
      .toHaveAttribute('href', `x-safari-${address}`);
    await expect(page.getByRole('link', { name: 'Ouvrir dans AI Wallet' }))
      .toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(address)}`);
  });

  test('a question sent before connecting rides in the Safari link and stays out of the app link', async ({ page }) => {
    const address = `${ORIGIN}/?module=inline`;
    await page.goto(address);
    await page.locator('textarea[name=question]').fill(DRAFT);
    // On a phone Return adds a line, and the send button sends.
    await page.getByRole('button', { name: 'Send' }).tap();
    await expect(page.getByRole('link', { name: 'Open in Safari' }))
      .toHaveAttribute('href', `x-safari-${address}#aiconnect-draft=${encodeURIComponent(DRAFT)}`);
    await expect(page.getByRole('link', { name: 'Open in AI Wallet' }))
      .toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(address)}`);
  });

  test('a Web Components module offers the same two links', async ({ page }) => {
    await page.goto('/elements.html');
    const inline = page.locator('aiconnect-chat[variant=inline]');
    await expect(inline.getByRole('link', { name: 'Open in Safari' }).first()).toBeVisible();
    await expect(inline.getByRole('link', { name: 'Open in AI Wallet' }).first())
      .toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(`${ORIGIN}/elements.html`)}`);
  });
});

test.describe('Chrome on an iPhone with iOS 16', () => {
  test.use(phone(IPHONE, CHROME_IOS.replace('OS 17_5', 'OS 16_7')));

  test('the connect window opens the page in AI Wallet alone', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(dialog.getByText('Continue in AI Wallet')).toBeVisible();
    await expect(dialog.getByRole('link')).toHaveCount(1);
    await expect(dialog.getByRole('link', { name: 'Open in AI Wallet' })).toBeVisible();
  });
});

const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0';
const WEBVIEW_ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP4A.250105.002; wv) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Version/4.0 Chrome/142.0.7444.102 Mobile Safari/537.36';

test.describe('Firefox on Android', () => {
  test.use(phone(devices['Pixel 7'], FIREFOX_ANDROID));

  test('the connect window adds the wallet from Firefox Add-ons', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(dialog.getByText('Add AI Wallet to Firefox and this site answers', { exact: false })).toBeVisible();
    const install = dialog.getByRole('link', { name: 'Add to Firefox' });
    await expect(install).toHaveAttribute('href', 'https://addons.mozilla.org/en-US/firefox/addon/ai-wallet/');
    await expect(install).toHaveAttribute('target', '_blank');
  });
});

test.describe('A web view on Android', () => {
  test.use(phone(devices['Pixel 7'], WEBVIEW_ANDROID));

  test('the connect window keeps the wallet\'s page', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(dialog.getByText('Add AI Wallet to your browser', { exact: false })).toBeVisible();
    const install = dialog.getByRole('link', { name: 'Install AI Wallet' });
    await expect(install).toHaveAttribute('href', 'https://tensorpass.app/wallet');
    await expect(dialog.getByRole('button', { name: 'Use TensorPass' })).toHaveCount(0);
  });
});
