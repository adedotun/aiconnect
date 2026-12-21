// The account menu beside the module's close button (#248): a round button with an account icon that opens the
// actions of accountMenuItems.ts, and stays out of the page when none applies. It follows the menu button pattern:
// the button says it opens a menu and whether it is open, the menu takes the focus on its first action, the arrow
// keys, Home and End move between the actions, Escape closes the menu alone and gives the focus back to the button,
// and Tab or a click outside closes it. An action closes it too. When the button leaves the page with the action,
// as after a sign out, the focus goes to the module's field (useFocusHandoff.ts).

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import type { AiConnect, LocalAccess } from '@tensorpass/aiconnect';
import { useAiConnect } from '../../AiConnectProvider.tsx';
import { BrandMark } from '../../BrandMark.tsx';
import { walletNameOf } from '../../failures/failureMessages.ts';
import { walletWords } from '../../messages.ts';
import type { PickerMessages } from '../../messages.ts';
import { namedWalletHost, useLocalAccess, walletStep } from '../../walletStep.ts';
import { AccountMark } from '../../WebAccountStep.tsx';
import { withAccount } from '../../webAccountMessages.ts';
import { isImeKey } from '../inputMethod.ts';
import { useFocusHandoff } from '../useFocusHandoff.ts';
import { accountMenuItems } from './accountMenuItems.ts';
import type { AccountMenuItem } from './accountMenuItems.ts';
import { AccountIcon, CheckIcon } from './icons.tsx';
import { useActionAttribute } from './moduleAnalytics.ts';

// One action of the menu: a link that opens a page, or a button that runs the action. A source carries its mark and
// is checked when it answers.
interface Row {
  key: string;
  label: string;
  mark?: ReactNode;
  href?: string;
  newTab?: boolean;
  run?: () => void;
  checked?: boolean;
  tracking?: { 'data-analytics'?: string };
}

// The wallet's install on this device, as the connect window offers it: the store's page on a computer, named
// Install AI Wallet in the menu, the app's links on a phone, or the button that opens the TensorPass app on Android.
function installRows(client: AiConnect, messages: PickerMessages, access: LocalAccess): Row[] {
  const route = client.walletRoute;
  const step = walletStep(route, messages, access);
  const rows: Row[] = step.links.map((link) => ({
    key: link.href, label: route.kind === 'install' ? messages.installButton : link.label, href: link.href,
    newTab: link.newTab,
  }));
  if (step.handOver) {
    rows.push({ key: 'handOver', label: step.handOver, run: () => void client.handOverToApp() });
  }
  return rows;
}

// The menu's rows: the two sources under their label, each with its mark and its name, then the other actions. The
// wallet's mark is the TensorPass mark, which AI Wallet's own icon carries.
function useMenuRows(items: AccountMenuItem[]): { sources: Row[]; actions: Row[] } {
  const { client, messages, moduleMessages } = useAiConnect();
  const access = useLocalAccess(client);
  const install = useActionAttribute('install');
  const connect = useActionAttribute('connect');
  const host = namedWalletHost(client.walletHost, client.walletRoute);
  const sources: Row[] = [];
  const actions: Row[] = [];
  for (const item of items) {
    const name = 'account' in item ? WEB_ACCOUNT_NAMES[item.account] : '';
    if (item.kind === 'source') {
      const wallet = item.source === 'wallet';
      sources.push({
        key: item.source, checked: item.checked, run: () => client.answerWith(item.source),
        label: wallet ? walletNameOf(host) : name,
        mark: wallet ? <BrandMark className="aic-web-mark" /> : <AccountMark account={item.account} />,
      });
    } else if (item.kind === 'install') {
      actions.push(...installRows(client, messages, access).map((row) => ({ ...row, tracking: install })));
    } else if (item.kind === 'connect') {
      const label = walletWords(messages, host).connectButton;
      actions.push({ key: 'connect', label, run: () => void client.connect(), tracking: connect });
    } else {
      const label = withAccount(moduleMessages.signOutOf, name);
      actions.push({ key: 'signOut', label, run: () => void client.signOut() });
    }
  }
  return { sources, actions };
}

function MenuRow({ row, onDone }: { row: Row; onDone: () => void }) {
  const body = (
    <>
      {row.checked === undefined ? null : (
        <span className="aic-menu-check" aria-hidden="true">{row.checked ? <CheckIcon /> : null}</span>
      )}
      {row.mark}
      <span className="aic-menu-text">{row.label}</span>
    </>
  );
  if (row.href) {
    return (
      <a role="menuitem" tabIndex={-1} className="aic-menu-item" href={row.href} onClick={onDone} {...row.tracking}
        {...(row.newTab ? { target: '_blank', rel: 'noreferrer' } : {})}>{body}</a>
    );
  }
  const run = () => {
    row.run?.();
    onDone();
  };
  return (
    <button type="button" role={row.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={row.checked}
      tabIndex={-1} className="aic-menu-item" onClick={run} {...row.tracking}>{body}</button>
  );
}

const ITEMS = '[role^="menuitem"]';

// Where an arrow key, Home or End moves the focus among the menu's actions, which wrap around. From the button,
// whose index is -1, the down arrow goes to the first action and the up arrow to the last.
const STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowDown: (index, count) => (index + 1) % count,
  ArrowUp: (index, count) => (index < 0 ? count - 1 : (index - 1 + count) % count),
  Home: () => 0,
  End: (_index, count) => count - 1,
};

// Whether the menu is open, and which action takes the focus as it opens. A press outside the menu closes it.
function useMenuState(rootRef: RefObject<HTMLDivElement | null>, menuRef: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState<'first' | 'last' | null>(null);
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>(ITEMS) ?? [])];
    (open === 'last' ? items.at(-1) : items[0])?.focus();
    const onPress = (event: PointerEvent) => {
      if (rootRef.current && !event.composedPath().includes(rootRef.current)) {
        setOpen(null);
      }
    };
    document.addEventListener('pointerdown', onPress, true);
    return () => document.removeEventListener('pointerdown', onPress, true);
  }, [open, rootRef, menuRef]);
  return [open, setOpen] as const;
}

export function AccountMenu({ placement = 'below' }: { placement?: 'below' | 'above' }) {
  const { client, state, moduleMessages } = useAiConnect();
  const items = accountMenuItems(state, client.walletHost !== null);
  const { sources, actions } = useMenuRows(items);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useMenuState(rootRef, menuRef);
  const handoff = useFocusHandoff<HTMLDivElement>();
  const setRoot = useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node;
    return handoff(node);
  }, [handoff]);
  const menuId = useId();
  if (items.length === 0) {
    return null;
  }
  const done = () => {
    setOpen(null);
    buttonRef.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => menuKey(event, { open: Boolean(open), setOpen, done });
  return (
    <div ref={setRoot} className="aic-account-menu" onKeyDown={onKeyDown}>
      <button ref={buttonRef} type="button" className="aic-round" aria-label={moduleMessages.accountMenu}
        title={moduleMessages.accountMenu} aria-haspopup="menu" aria-expanded={Boolean(open)}
        aria-controls={open ? menuId : undefined} onClick={() => setOpen(open ? null : 'first')}>
        <AccountIcon />
      </button>
      {open ? (
        <div ref={menuRef} id={menuId} className="aic-menu" role="menu" aria-label={moduleMessages.accountMenu}
          data-placement={placement}>
          {sources.length ? (
            <>
              <div role="group" aria-label={moduleMessages.answersWith} className="aic-menu-group">
                <p className="aic-menu-label" aria-hidden="true">{moduleMessages.answersWith}</p>
                {sources.map((row) => <MenuRow key={row.key} row={row} onDone={done} />)}
              </div>
              <div role="separator" className="aic-menu-separator" />
            </>
          ) : null}
          {actions.map((row) => <MenuRow key={row.key} row={row} onDone={done} />)}
        </div>
      ) : null}
    </div>
  );
}

interface MenuKeys {
  open: boolean;
  setOpen: (open: 'first' | 'last' | null) => void;
  done: () => void;
}

// The keys of the button and of the open menu. Escape is cancelled once the menu took it, so the module's own
// Escape listener and the browser's close watcher leave the module open (escapeOwner.ts, closeRequest.ts).
function menuKey(event: KeyboardEvent<HTMLDivElement>, { open, setOpen, done }: MenuKeys) {
  const target = event.target as HTMLElement;
  if (!open) {
    if (target.getAttribute('aria-haspopup') && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      setOpen(event.key === 'ArrowUp' ? 'last' : 'first');
    }
    return;
  }
  if (event.key === 'Escape' && !isImeKey(event.nativeEvent)) {
    event.preventDefault();
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
    done();
    return;
  }
  // Tab leaves the menu from its button, so the focus goes on to the control after it, or before it with Shift.
  if (event.key === 'Tab') {
    done();
    return;
  }
  const items = [...(event.currentTarget.querySelectorAll<HTMLElement>(ITEMS))];
  const step = STEPS[event.key];
  if (step && items.length) {
    event.preventDefault();
    items[step(items.indexOf(target), items.length)].focus();
  } else if (event.key === ' ' && target instanceof HTMLAnchorElement) {
    event.preventDefault();
    target.click();
  }
}
