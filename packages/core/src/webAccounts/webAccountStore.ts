// Where a web account's credential lives: the site's own localStorage, for this origin only, under one
// key. Every script of the site's pages can read it, which the AI Wallet's accounts are kept from: the
// wallet holds those in the extension. Signing out removes it. A browser that refuses storage, such as a
// private window with storage blocked, keeps the credential for the page's life only. Beside it, under its own
// key, the store keeps whether the visitor picked the web account to answer the site while the wallet can answer
// it too (client.ts), and signing out forgets that choice with the credential.

export type WebAccountId = 'tensorpass' | 'openrouter';

// An OpenRouter key bound to the visitor's own credits.
export interface OpenRouterCredential {
  account: 'openrouter';
  key: string;
}

// A TensorPass plan token of a few minutes, its refresh token, and when the access token ends, in epoch
// milliseconds.
export interface TensorPassCredential {
  account: 'tensorpass';
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export type WebCredential = OpenRouterCredential | TensorPassCredential;

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const WEB_ACCOUNT_KEY = 'aiconnect:web-account';
export const WEB_CHOICE_KEY = 'aiconnect:answers-with';
const WEB_CHOICE = 'web';

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function credentialOf(value: unknown): WebCredential | null {
  const held = value as Record<string, unknown> | null;
  if (held?.account === 'openrouter' && isText(held.key)) {
    return { account: 'openrouter', key: held.key };
  }
  if (held?.account === 'tensorpass' && isText(held.accessToken) && isText(held.refreshToken)
    && typeof held.expiresAt === 'number') {
    return {
      account: 'tensorpass', accessToken: held.accessToken, refreshToken: held.refreshToken, expiresAt: held.expiresAt,
    };
  }
  return null;
}

// What tells one sign in from another: an OpenRouter key, or a TensorPass refresh token, which each renewal
// replaces.
function identityOf(credential: WebCredential): string {
  return credential.account === 'openrouter' ? `openrouter:${credential.key}` : `tensorpass:${credential.refreshToken}`;
}

function parsed(raw: string): WebCredential | null {
  try {
    return credentialOf(JSON.parse(raw));
  } catch {
    return null;
  }
}

// Reading `localStorage` itself throws where the browser blocks storage. A server render has none.
function pageStorage(): KeyValueStorage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

export class WebAccountStore {
  private memory: WebCredential | null = null;
  private memoryChosen = false;
  // Set once the browser refuses storage: the credential then lives in this page alone.
  private memoryOnly: boolean;
  private readonly storage: KeyValueStorage | null;

  constructor(storage: KeyValueStorage | null = pageStorage()) {
    this.storage = storage;
    this.memoryOnly = !storage;
  }

  read(): WebCredential | null {
    if (this.memoryOnly || !this.storage) {
      return this.memory;
    }
    try {
      const raw = this.storage.getItem(WEB_ACCOUNT_KEY);
      return raw ? parsed(raw) : null;
    } catch {
      this.memoryOnly = true;
      return this.memory;
    }
  }

  save(credential: WebCredential): void {
    this.memory = credential;
    if (this.memoryOnly || !this.storage) {
      return;
    }
    try {
      this.storage.setItem(WEB_ACCOUNT_KEY, JSON.stringify(credential));
    } catch {
      this.memoryOnly = true;
    }
  }

  forget(): void {
    this.memory = null;
    this.choose(false);
    try {
      this.storage?.removeItem(WEB_ACCOUNT_KEY);
    } catch {
      // Nothing was stored.
    }
  }

  // Whether the visitor picked the web account over the wallet for this site.
  chosen(): boolean {
    if (this.memoryOnly || !this.storage) {
      return this.memoryChosen;
    }
    try {
      return this.storage.getItem(WEB_CHOICE_KEY) === WEB_CHOICE;
    } catch {
      return this.memoryChosen;
    }
  }

  // Keeps the choice of the web account, or forgets it, which leaves the wallet to answer.
  choose(web: boolean): void {
    this.memoryChosen = web;
    if (this.memoryOnly || !this.storage) {
      return;
    }
    try {
      if (web) {
        this.storage.setItem(WEB_CHOICE_KEY, WEB_CHOICE);
      } else {
        this.storage.removeItem(WEB_CHOICE_KEY);
      }
    } catch {
      // The choice holds for the page's life.
    }
  }

  // Forgets the credential a provider refused while it is still the one stored. Every tab of the site
  // shares the entry, so another tab may have renewed it or signed in to another account since this page
  // read it, and that credential stays.
  forgetRefused(refused: WebCredential): void {
    const held = this.read();
    if (held && identityOf(held) === identityOf(refused)) {
      this.forget();
    }
  }
}
