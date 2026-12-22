// Tests of what the page asks of a connected wallet: a chat carries the site's devId only when the
// site has one, streamed events reach the request's hooks, and dictation is offered only when both
// the wallet and the answering account support it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChatResponse, WalletLink } from './types.ts';
import type { ChatEvent, WalletProvider } from './walletProvider.ts';
import { walletDictation, walletSession } from './walletSession.ts';

type Connected = Extract<WalletLink, { connected: true }>;

const answer: ChatResponse = {
  message: { role: 'assistant', content: 'Hello' },
  finishReason: 'stop',
  model: 'test-model',
};

function fakeWallet(events: ChatEvent[] = []) {
  const calls: { method: string; params: unknown; signal?: AbortSignal }[] = [];
  const wallet: WalletProvider = {
    isAIWallet: true,
    request(method, params, onEvent, signal) {
      calls.push({ method, params, signal });
      for (const event of events) {
        onEvent?.(event);
      }
      return Promise.resolve(answer);
    },
    onLink: () => () => {},
  };
  return { wallet, calls };
}

test('a chat carries messages, tools, options, signal and the site devId to the wallet', async () => {
  const { wallet, calls } = fakeWallet([
    { kind: 'start', providerName: 'Test Provider', model: 'test-model' },
    { kind: 'text', delta: 'Hel' },
    { kind: 'text', delta: 'lo' },
  ]);
  const link: Connected = { connected: true, providerName: 'Test Provider', model: 'test-model' };
  const session = walletSession(wallet, link, 'dev-123');
  const controller = new AbortController();
  const starts: unknown[] = [];
  const texts: string[] = [];

  const result = await session.chat({
    messages: [{ role: 'user', content: 'Hi' }],
    signal: controller.signal,
    onStart: (start) => starts.push(start),
    onText: (delta) => texts.push(delta),
  });

  assert.equal(session.providerId, 'aiwallet');
  assert.equal(session.model, 'test-model');
  assert.equal(result, answer);
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.method, 'chat');
  // Field by field, so omitting an empty tools or options key later does not fail this test.
  const params = calls[0]?.params as { messages: unknown; tools: unknown; options: unknown; devId: unknown };
  assert.deepEqual(params.messages, [{ role: 'user', content: 'Hi' }]);
  assert.equal(params.tools, undefined);
  assert.equal(params.options, undefined);
  assert.equal(params.devId, 'dev-123');
  // deepEqual treats any two AbortSignals as equal, so abort and check the signal the wallet
  // received is the one that aborted.
  controller.abort();
  assert.equal(calls[0]?.signal?.aborted, true);
  assert.deepEqual(starts, [{ providerName: 'Test Provider', model: 'test-model' }]);
  assert.deepEqual(texts, ['Hel', 'lo']);
});

test('without a devId or model, neither is invented', async () => {
  const { wallet, calls } = fakeWallet();
  const session = walletSession(wallet, { connected: true, providerName: 'Test Provider' }, undefined);

  await session.chat({ messages: [] });

  assert.equal(session.model, '');
  const params = calls[0]?.params as { messages: unknown; tools: unknown; options: unknown };
  assert.deepEqual(params.messages, []);
  assert.equal(params.tools, undefined);
  assert.equal(params.options, undefined);
  assert.equal('devId' in (calls[0]?.params as object), false);
});

test('dictation needs both a wallet that dictates and an account that transcribes', () => {
  const { wallet } = fakeWallet();
  const dictate = () => ({ sendFrame: () => {}, finish: () => Promise.resolve('') });
  const withDictation: WalletProvider = { ...wallet, dictate };

  assert.equal(walletDictation(wallet, { connected: true, providerName: 'P', dictation: 'live' }), null);
  assert.equal(walletDictation(withDictation, { connected: true, providerName: 'P' }), null);
  assert.equal(walletDictation(withDictation, { connected: true, providerName: 'P', dictation: 'none' }), null);

  const live = walletDictation(withDictation, { connected: true, providerName: 'P', dictation: 'live' });
  assert.equal(live?.mode, 'live');
  assert.equal(typeof live?.start, 'function');

  const file = walletDictation(withDictation, { connected: true, providerName: 'P', dictation: 'file' });
  assert.equal(file?.mode, 'file');
  assert.equal(typeof file?.start, 'function');
});

test('dictation start stays bound to the wallet it came from', () => {
  const { wallet } = fakeWallet();
  const receivers: unknown[] = [];
  const methodWallet = {
    ...wallet,
    dictate() {
      receivers.push(this);
      return { sendFrame: () => {}, finish: () => Promise.resolve('') };
    },
  };

  const dictation = walletDictation(methodWallet, { connected: true, providerName: 'P', dictation: 'live' });
  dictation?.start({ language: 'en-US' }, () => {});

  assert.deepEqual(receivers, [methodWallet]);
});
