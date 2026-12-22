// The focus of the question box and of the search bar under forced colours, such as Windows High Contrast, read in
// Chromium's computed styles with forced colours emulated. Forced colours take away the box shadow that draws the
// focus ring, so the focused box draws an outline there (composer.css, search.css), in the inline chat, the search
// bar, the panel, the popup and the full page mode. The box at rest draws none, and no ancestor that clips its
// overflow cuts the outline. Reading the computed style catches a later rule that wins in the cascade.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const MODULES = [
  { module: 'inline', opener: null, box: '.aic-field', field: '.aic-field-input' },
  { module: 'search', opener: null, box: '.aic-search-bar', field: '.aic-search-input' },
  { module: 'panel', opener: '.aic-launcher', box: '.aic-field', field: '.aic-field-input' },
  { module: 'popup', opener: '.aic-fab', box: '.aic-field', field: '.aic-field-input' },
  { module: 'page', opener: '.aic-launcher', box: '.aic-field', field: '.aic-field-input' },
];

// The outline of `box`, and the first ancestor whose clipped overflow cuts it, if any.
function outlineOf(page: Page, box: string) {
  return page.locator(box).first().evaluate((element) => {
    const style = getComputedStyle(element);
    const reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    const own = element.getBoundingClientRect();
    let clippedBy = '';
    for (let node = element.parentElement; node && !clippedBy; node = node.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(node);
      const edge = node.getBoundingClientRect();
      const cuts = own.left - reach < edge.left || own.right + reach > edge.right
        || own.top - reach < edge.top || own.bottom + reach > edge.bottom;
      if ((overflowX !== 'visible' || overflowY !== 'visible') && cuts) {
        clippedBy = node.className;
      }
    }
    return { style: style.outlineStyle, clippedBy };
  });
}

for (const { module, opener, box, field } of MODULES) {
  test(`under forced colours the focused box of the ${module} draws an outline`, async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(`/?module=${module}`);
    if (opener) {
      await page.locator(opener).click();
    }
    // Opening a module on a computer focuses its question box, so the box is read at rest once the focus left it.
    await page.locator(field).evaluate((element) => (element as HTMLElement).blur());
    expect((await outlineOf(page, box)).style).toBe('none');

    await page.locator(field).focus();
    const focused = await outlineOf(page, box);
    expect(focused.style).not.toBe('none');
    expect(focused.clippedBy).toBe('');
  });
}
