// The connection step a visitor without AI Wallet sees lines its buttons up: the links that get the wallet, or
// the button that opens the TensorPass app on Android, fill the same width as Sign in with OpenRouter under them,
// with their words in the middle. The test reads it in the popup, the side panel, the full page mode, the inline
// chat and the search bar, in the five languages with Hebrew and Arabic from right to left, in the connect window,
// on an iPhone browser that gets two links, on Android, and in the Web Components.

import { devices, expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const COMPUTER = { width: 1280, height: 800 };
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
  + 'CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1';
const LANGUAGES = ['en', 'fr', 'he', 'ar', 'zh'];

type Form = 'popup' | 'panel' | 'page' | 'inline' | 'search';

// Phones are emulated in Chromium, whatever browser the device list names.
const phone = (device: typeof devices['iPhone 15'], userAgent = device.userAgent) => ({
  userAgent, viewport: device.viewport, deviceScaleFactor: device.deviceScaleFactor, isMobile: device.isMobile,
  hasTouch: device.hasTouch,
});

// Opens the module and shows its connection step. The search bar shows it once a question is sent.
async function openStep(page: Page, form: Form, lang = 'en'): Promise<Locator> {
  await page.goto(`/?module=${form}&lang=${lang}`);
  const opener = { popup: '.aic-fab', panel: '.aic-launcher', page: '.aic-launcher', inline: null, search: null }[form];
  if (opener) {
    await page.locator(opener).click();
  }
  if (form === 'search') {
    await page.locator('.aic-search-input').fill('A calm book');
    await page.keyboard.press('Enter');
  }
  const card = page.locator(`.aic-${form} .aic-connect-card`);
  await expect(card).toBeVisible();
  return card;
}

// Every button that gets the wallet starts and ends where the first sign in does, and centres its words. The boxes
// are read again until they hold, since a step shown for a question rises in with its turn.
async function expectOneColumn(install: Locator, signIn: Locator, count = 1) {
  await expect(install).toHaveCount(count);
  await expect(async () => {
    const column = (await signIn.boundingBox())!;
    for (const button of await install.all()) {
      const box = (await button.boundingBox())!;
      expect(Math.abs(box.x - column.x), 'start').toBeLessThanOrEqual(1);
      expect(Math.abs(box.width - column.width), 'width').toBeLessThanOrEqual(1);
    }
  }).toPass({ timeout: 5000 });
  for (const button of await install.all()) {
    await expect(button).toHaveCSS('justify-content', 'center');
  }
}

const installOf = (card: Locator) => card.locator('.aic-note-actions').locator('a, button');
const signInOf = (card: Locator) => card.locator('.aic-web-button').first();

test.describe('on a computer', () => {
  test.use({ viewport: COMPUTER });

  for (const form of ['popup', 'panel', 'page', 'inline', 'search'] as const) {
    test(`${form}: Add to Chrome fills the width of the sign in`, async ({ page }) => {
      const card = await openStep(page, form);
      await expectOneColumn(installOf(card), signInOf(card));
    });
  }

  for (const lang of LANGUAGES) {
    test(`${lang}: the panel's buttons line up, and so does the step shown for a question`, async ({ page }) => {
      const card = await openStep(page, 'panel', lang);
      await expectOneColumn(installOf(card), signInOf(card));
      await page.locator('.aic-field-input').fill('A calm book');
      await page.keyboard.press('Enter');
      const asked = page.locator('.aic-panel .aic-turn .aic-connect-card');
      await expect(asked).toBeVisible();
      await expectOneColumn(installOf(asked), signInOf(asked));
    });
  }

  test('the connect window keeps its install button as wide as the sign in', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Connect your AI' }).click();
    const dialog = page.getByRole('dialog', { name: 'Connect your AI' });
    await expectOneColumn(dialog.locator('.aic-primary'), dialog.locator('.aic-web-button').first());
  });

  test('the Web Components line the buttons up in their shadow root', async ({ page }) => {
    await page.goto('/elements.html');
    const card = page.locator('aiconnect-chat[variant="inline"] .aic-connect-card');
    await expect(card).toBeVisible();
    await expectOneColumn(installOf(card), signInOf(card));
  });
});

test.describe('in Chrome on an iPhone', () => {
  test.use(phone(devices['iPhone 15'], CHROME_IOS));

  for (const lang of ['en', 'he']) {
    test(`${lang}: Open in Safari and Open in AI Wallet stand one under the other at the sign in's width`, async ({
      page,
    }) => {
      const card = await openStep(page, 'inline', lang);
      await expectOneColumn(installOf(card), signInOf(card), 2);
      const [safari, app] = await installOf(card).all();
      expect((await app.boundingBox())!.y).toBeGreaterThan((await safari.boundingBox())!.y);
    });
  }
});

test.describe('in Chrome on Android', () => {
  test.use(phone(devices['Pixel 7']));

  test('Use TensorPass fills the width of the sign in', async ({ page }) => {
    const card = await openStep(page, 'panel');
    await expectOneColumn(installOf(card), signInOf(card));
    await expect(installOf(card)).toHaveText('Use TensorPass');
  });
});
