// Every chat keeps its conversation, which follows the visitor from page to page. A reload stands for the next page
// of a site whose every link loads a page. A played wallet answers each chat with the count of the
// questions it was sent, so an answer after the reload shows the model read the conversation of the page before. The
// popup the visitor left open opens again on a wide screen and stays closed on a phone, where it would cover the
// page, New chat forgets the conversation, and two chats of one page each keep their own.

import { devices, expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const IPHONE = devices['iPhone 15'];

async function playWallet(page: Page) {
  await page.addInitScript(() => {
    Object.assign(window, {
      aiwallet: {
        isAIWallet: true,
        host: 'extension',
        onLink: () => () => undefined,
        request: async (method: string, params: { messages: { role: string }[] },
          onEvent?: (event: unknown) => void) => {
          if (method === 'status' || method === 'connect') {
            return { connected: true, providerName: 'Claude', model: 'claude-test' };
          }
          if (method !== 'chat') {
            return {};
          }
          const asked = params.messages.filter((message) => message.role === 'user').length;
          const text = `You asked ${asked} questions.`;
          onEvent?.({ kind: 'start', providerName: 'Claude', model: 'claude-test' });
          onEvent?.({ kind: 'text', delta: text });
          return { message: { role: 'assistant', content: text }, finishReason: 'stop', model: 'claude-test' };
        },
      },
    });
  });
}

async function ask(chat: Locator, question: string, answer: string) {
  const field = chat.getByRole('textbox', { name: 'Ask a question' });
  await field.fill(question);
  // The send button sends on a computer and on a phone, where Return adds a line.
  await chat.getByRole('button', { name: 'Send' }).click();
  await expect(chat.locator('.aic-answer').last()).toHaveText(answer);
}

test('the popup takes its conversation back after a reload, open as the visitor left it', async ({ page }) => {
  await playWallet(page);
  await page.goto('/?module=popup');
  await page.locator('.aic-fab').click();
  await ask(page.locator('body'), 'A calm book for tonight', 'You asked 1 questions.');
  await page.reload();
  await expect(page.locator('.aic-question')).toHaveText([/A calm book for tonight$/]);
  await expect(page.getByRole('textbox', { name: 'Ask a question' })).toBeVisible();
  await ask(page.locator('body'), 'And one more?', 'You asked 2 questions.');
});

test('New chat forgets the kept conversation, and the next page starts empty', async ({ page }) => {
  await playWallet(page);
  await page.goto('/?module=inline');
  await ask(page.locator('body'), 'A calm book for tonight', 'You asked 1 questions.');
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.reload();
  await ask(page.locator('body'), 'A funny book', 'You asked 1 questions.');
  await expect(page.locator('.aic-question')).toHaveText([/A funny book$/]);
});

test('the search bar starts empty on the next page', async ({ page }) => {
  await playWallet(page);
  await page.goto('/?module=search');
  const field = page.locator('.aic-search-input');
  await field.fill('A calm book for tonight');
  await field.press('Enter');
  await expect(page.locator('.aic-answer')).toHaveText('You asked 1 questions.');
  await page.reload();
  await expect(page.locator('.aic-search-input')).toBeVisible();
  await expect(page.locator('.aic-answer')).toHaveCount(0);
});

test('the Web Components popup takes its conversation back after a reload', async ({ page }) => {
  await playWallet(page);
  await page.goto('/elements.html');
  const popup = page.locator('aiconnect-chat[variant="popup"]');
  await popup.locator('.aic-fab').click();
  await ask(popup, 'A calm book for tonight', 'You asked 1 questions.');
  await page.reload();
  await expect(popup).toHaveAttribute('open', '');
  await expect(popup.locator('.aic-question')).toHaveText([/A calm book for tonight$/]);
});

test('the inline chat and the popup of one page, with the same instructions, each keep their own conversation',
  async ({ page }) => {
    await playWallet(page);
    await page.goto('/elements.html');
    const inline = page.locator('aiconnect-chat[variant="inline"]');
    const popup = page.locator('aiconnect-chat[variant="popup"]');
    await ask(inline, 'A calm book for tonight', 'You asked 1 questions.');
    await popup.locator('.aic-fab').click();
    await ask(popup, 'Something funny', 'You asked 1 questions.');
    await page.reload();
    await expect(inline.locator('.aic-question')).toHaveText([/A calm book for tonight$/]);
    await expect(popup.locator('.aic-question')).toHaveText([/Something funny$/]);
  });

test.describe('on an iPhone', () => {
  // Phones are emulated in Chromium, whatever browser the device list names.
  test.use({
    userAgent: IPHONE.userAgent, viewport: IPHONE.viewport, deviceScaleFactor: IPHONE.deviceScaleFactor,
    isMobile: IPHONE.isMobile, hasTouch: IPHONE.hasTouch,
  });

  test('the popup stays closed on the next page, with the conversation there once opened', async ({ page }) => {
    await playWallet(page);
    await page.goto('/?module=popup');
    await page.locator('.aic-fab').tap();
    await ask(page.locator('body'), 'A calm book for tonight', 'You asked 1 questions.');
    await page.reload();
    await expect(page.locator('.aic-fab')).toHaveAttribute('aria-expanded', 'false');
    await page.locator('.aic-fab').tap();
    await expect(page.locator('.aic-question')).toHaveText([/A calm book for tonight$/]);
  });
});
