// The Return key of the question box. On a computer Enter sends the question, Shift and Enter add a line, and the
// keyboard's hint names the key Send. On a touch screen the keyboard works as in a messaging app: Return adds a line,
// the hint names the key a new line, and the send button sends. The inline chat and the popup share the question
// box (Composer.tsx). A touch screen is emulated in Chromium with Playwright's phone settings.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const MODULES = [
  { module: 'inline', opener: null },
  { module: 'popup', opener: '.aic-fab' },
];

async function questionBox(page: Page, module: string, opener: string | null, touch: boolean) {
  await page.goto(`/?module=${module}`);
  if (opener) {
    await (touch ? page.locator(opener).tap() : page.locator(opener).click());
  }
  return page.locator('.aic-field-input');
}

for (const { module, opener } of MODULES) {
  test(`on a computer, Enter sends the question in the ${module} and Shift and Enter add a line`, async ({ page }) => {
    const field = await questionBox(page, module, opener, false);
    await expect(field).toHaveAttribute('enterkeyhint', 'send');
    await field.fill('A calm book');
    await field.press('Shift+Enter');
    await field.pressSequentially('for tonight');
    await expect(field).toHaveValue('A calm book\nfor tonight');
    await expect(page.locator('.aic-question')).toHaveCount(0);

    await field.press('Enter');
    await expect(page.locator('.aic-question')).toContainText('A calm book');
    await expect(field).toHaveValue('');
  });
}

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const { module, opener } of MODULES) {
    test(`Return adds a line in the ${module} and the send button sends the question`, async ({ page }) => {
      const field = await questionBox(page, module, opener, true);
      await expect(field).toHaveAttribute('enterkeyhint', 'enter');
      await field.fill('A calm book');
      await field.press('Enter');
      await field.pressSequentially('for tonight');
      await expect(field).toHaveValue('A calm book\nfor tonight');
      await expect(page.locator('.aic-question')).toHaveCount(0);

      await page.getByRole('button', { name: 'Send' }).tap();
      await expect(page.locator('.aic-question')).toContainText('A calm book');
      await expect(field).toHaveValue('');
    });
  }
});
