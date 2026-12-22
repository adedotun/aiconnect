// The actions of the account menu, each only where it applies (#248): the switch between the wallet and the web
// account signed in on the page once both can answer the site, with the one that answers marked; while a web account
// answers alone, the wallet's install without the wallet, or its connection once installed; and the web account's
// sign out whenever the site keeps one. A wallet that answers with no web account signed in leaves the menu empty.

import type { ConnectionState, WebAccountId } from '@tensorpass/aiconnect';

export type AccountMenuItem =
  | { kind: 'source'; source: 'wallet' | 'web'; account: WebAccountId; checked: boolean }
  | { kind: 'install' }
  | { kind: 'connect' }
  | { kind: 'signOut'; account: WebAccountId };

/** The menu's actions for the state, with whether the page found the wallet. */
export function accountMenuItems(state: ConnectionState, walletFound: boolean): AccountMenuItem[] {
  if (state.status !== 'connected') {
    return [];
  }
  const { account, otherSource } = state;
  const web = account ?? (otherSource === 'wallet' ? undefined : otherSource);
  if (!web) {
    return [];
  }
  const signOut: AccountMenuItem = { kind: 'signOut', account: web };
  if (otherSource) {
    return [
      { kind: 'source', source: 'wallet', account: web, checked: !account },
      { kind: 'source', source: 'web', account: web, checked: Boolean(account) },
      signOut,
    ];
  }
  return [{ kind: walletFound ? 'connect' : 'install' }, signOut];
}
