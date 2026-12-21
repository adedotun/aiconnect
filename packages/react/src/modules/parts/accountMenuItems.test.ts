import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConnectionState, ProviderSession } from '@tensorpass/aiconnect';
import { accountMenuItems } from './accountMenuItems.ts';

const session = {} as ProviderSession;
const kinds = (state: ConnectionState, walletFound: boolean) => accountMenuItems(state, walletFound)
  .map((item) => (item.kind === 'source' ? `${item.source}${item.checked ? '*' : ''}` : item.kind));

const WEB: ConnectionState = { status: 'connected', providerName: 'OpenRouter', session, account: 'openrouter' };
const WALLET: ConnectionState = { status: 'connected', providerName: 'Claude', session };

test('a web account alone offers the wallet\'s install, or its connection once the page found it, and its sign out',
  () => {
    assert.deepEqual(kinds(WEB, false), ['install', 'signOut']);
    assert.deepEqual(kinds(WEB, true), ['connect', 'signOut']);
  });

test('with both sources, the switch marks the one that answers, and the web account can sign out', () => {
  assert.deepEqual(kinds({ ...WALLET, otherSource: 'openrouter' }, true), ['wallet*', 'web', 'signOut']);
  assert.deepEqual(kinds({ ...WEB, otherSource: 'wallet' }, true), ['wallet', 'web*', 'signOut']);
  assert.deepEqual(accountMenuItems({ ...WALLET, otherSource: 'tensorpass' }, true).at(-1),
    { kind: 'signOut', account: 'tensorpass' });
});

test('a wallet that answers alone, or a site that is not connected, has no menu', () => {
  assert.deepEqual(kinds(WALLET, true), []);
  assert.deepEqual(kinds({ status: 'disconnected' }, true), []);
  assert.deepEqual(kinds({ status: 'noWallet' }, false), []);
});
