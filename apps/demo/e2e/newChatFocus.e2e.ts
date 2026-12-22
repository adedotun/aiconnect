// New chat takes its own button out of the header. With a keyboard the focus moves to the question box in
// every chat module, so the visitor starts over without leaving the chat. On an iPhone, a touch screen, the
// box stays unfocused, so the tap does not open the phone's keyboard (the rule of useOverlay.ts on open).

import { devices, expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const IPHONE = devices['iPhone 15'];
const OPENERS: Record<string, string> = { popup: '.aic-fab', panel: '.aic-launcher', page: '.aic-launcher' };

// Opens the module and asks one question, which brings the New chat button into the header.
async function askOnce(page: Page, module: string, tap: boolean) {
  await page.goto(`/?module=${module}`);
  const opener = OPENERS[module];
  if (opener) {
    await (tap ? page.locator(opener).tap() : page.locator(opener).click());
  }
  const field = page.getByRole('textbox', { name: 'Ask a question' });
  await field.fill('A calm book');
  // On a touch screen Return adds a line, and the send button sends.
  await (tap ? page.getByRole('button', { name: 'Send' }).tap() : field.press('Enter'));
  await expect(page.locator('.aic-question')).toHaveCount(1);
  return field;
}

for (const module of ['inline', 'popup', 'panel', 'page']) {
  test(`${module}: New chat returns focus to the question`, async ({ page }) => {
    const field = await askOnce(page, module, false);
    const reset = page.getByRole('button', { name: 'New chat' });
    await reset.focus();
    await reset.press('Enter');
    await expect(field).toBeFocused();
    await expect(page.locator('.aic-question')).toHaveCount(0);
  });
}

test.describe('on an iPhone', () => {
  // Phones are emulated in Chromium, whatever browser the device list names.
  test.use({
    userAgent: IPHONE.userAgent, viewport: IPHONE.viewport, deviceScaleFactor: IPHONE.deviceScaleFactor,
    isMobile: IPHONE.isMobile, hasTouch: IPHONE.hasTouch,
  });

  for (const module of ['inline', 'popup']) {
    test(`${module}: a tap on New chat leaves the question box unfocused`, async ({ page }) => {
      const field = await askOnce(page, module, true);
      await page.getByRole('button', { name: 'New chat' }).tap();
      await expect(page.locator('.aic-question')).toHaveCount(0);
      await expect(field).not.toBeFocused();
    });
  }
});
