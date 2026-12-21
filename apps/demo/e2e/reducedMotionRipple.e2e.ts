// The ripple of the popup's floating button while the chat answers, read in Chromium's computed styles with the
// visitor's motion preference emulated. The two rings are the button's ::before and ::after, which the reduced
// motion rule's `.aic-fab *` does not match, so launchers.css names them: under reduced motion they stand still, and
// without it they ripple. Reading the computed style catches a later rule that wins in the cascade.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// The animations of the button's two rings while the chat answers, which marks the button `data-live`.
async function rippleOf(page: Page) {
  await page.goto('/?module=popup');
  return page.locator('.aic-fab').evaluate((button) => {
    button.setAttribute('data-live', '');
    return [getComputedStyle(button, '::before').animationName, getComputedStyle(button, '::after').animationName];
  });
}

test('under reduced motion the ripple of the floating button stands still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await rippleOf(page)).toEqual(['none', 'none']);
});

test('without reduced motion the ripple of the floating button runs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await rippleOf(page)).toEqual(['aic-ripple', 'aic-ripple']);
});
