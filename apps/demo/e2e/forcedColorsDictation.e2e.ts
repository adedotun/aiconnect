// The dictation under forced colours, such as Windows High Contrast, read in Chromium's computed styles with forced
// colours emulated. Forced colours give every background the canvas colour, so the waveform bars keep a system colour
// of their own and the listening box turns its edge to the system's colour for a selected item (dictation.css), in
// the inline chat and in the search bar. Reading the computed style catches a later rule that wins in the cascade.
// The dictation hears Chromium's fake microphone and a played speech recognition.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Chromium's fake microphone, granted to the page, for the dictation.
test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['microphone'],
});

const MODULES = [
  { module: 'inline', box: '.aic-field' },
  { module: 'search', box: '.aic-search-bar' },
];

// The browser's speech recognition, played: it hears "A calm book" and keeps listening until asked to end.
async function playRecognition(page: Page) {
  await page.addInitScript(() => {
    class PlayedRecognition {
      onresult: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const results = { length: 1, 0: { isFinal: false, 0: { transcript: 'A calm book' } } };
        setTimeout(() => this.onresult?.({ results }));
      }
      stop() {
        setTimeout(() => this.onend?.());
      }
      abort() {
        setTimeout(() => this.onend?.());
      }
    }
    Object.assign(window, { SpeechRecognition: PlayedRecognition, webkitSpeechRecognition: PlayedRecognition });
  });
}

for (const { module, box } of MODULES) {
  test(`under forced colours the ${module} shows the waveform and the listening edge`, async ({ page }) => {
    await playRecognition(page);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(`/?module=${module}&attachments`);
    const restingEdge = await page.locator(box).first().evaluate((element) => getComputedStyle(element).borderTopColor);

    await page.getByRole('button', { name: 'Dictate' }).click();
    await expect(page.locator('.aic-dictation-words')).toHaveText('A calm book');
    // The search bar's edge changes colour over a transition of 160 ms (search.css).
    await page.waitForTimeout(400);
    const listening = await page.locator(box).first().evaluate((element) => ({
      edge: getComputedStyle(element).borderTopColor,
      surface: getComputedStyle(element).backgroundColor,
      bar: getComputedStyle(element.querySelector('.aic-wave i') as Element).backgroundColor,
    }));
    expect(listening.bar).not.toBe(listening.surface);
    expect(listening.edge).not.toBe(restingEdge);
  });
}
