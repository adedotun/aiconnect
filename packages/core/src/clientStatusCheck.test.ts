// The page's first status check against a wallet whose `request` throws before it returns a promise, as AI Wallet's
// page script does on a page served over plain HTTP from a network address: the check fails, the page leaves
// `checking`, and nothing rejects unhandled.

import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AiConnect } from './client.ts';
import type { WalletProvider } from './walletProvider.ts';

const GLOBALS = ['window', 'location', 'localStorage', 'aiwallet'];

// A page of shop.example on http://192.168.1.20 with the TensorPass app's wallet, whose page script names each
// request with `crypto.randomUUID`, which only a secure context has.
function pageWithThrowingWallet(): string[] {
  const stored = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  };
  const location = { href: 'http://192.168.1.20:3000/', origin: 'http://192.168.1.20:3000' };
  const asked: string[] = [];
  const wallet: WalletProvider = {
    isAIWallet: true,
    host: 'app',
    onLink: () => () => undefined,
    request: (method) => {
      asked.push(method);
      throw new TypeError('crypto.randomUUID is not a function');
    },
  };
  const values = { window: Object.assign(new EventTarget(), { localStorage, location }), location, localStorage,
    aiwallet: wallet };
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  return asked;
}

afterEach(() => {
  for (const name of GLOBALS) {
    delete (globalThis as Record<string, unknown>)[name];
  }
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('a wallet whose status check throws leaves the page disconnected with no unhandled rejection', async (t) => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => void unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);
  t.after(() => process.off('unhandledRejection', onUnhandled));
  const asked = pageWithThrowingWallet();

  const client = new AiConnect();
  await tick();
  await tick();

  assert.deepEqual(asked, ['status']);
  assert.equal(client.state.status, 'disconnected');
  assert.deepEqual(unhandled, []);
});

test('after a status check that throws, a Connect tap shows the wallet\'s error', async () => {
  pageWithThrowingWallet();
  const client = new AiConnect();
  await tick();

  await client.connect();

  assert.equal(client.state.status, 'error');
  assert.match(client.state.status === 'error' ? client.state.message : '', /randomUUID/);
});
