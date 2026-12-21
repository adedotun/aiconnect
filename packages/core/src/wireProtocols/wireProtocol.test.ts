// Unit tests of the helpers every wire protocol shares.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WalletRequestError } from '../walletProvider.ts';
import { allowedToolUse, declaredToolChoice, filePart, requestToolArguments } from './wireProtocol.ts';

test('tool call arguments the shared parser refuses are a request refused with a 400', () => {
  const refusals = [['null', 'not a JSON object'], ['[1,2]', 'not a JSON object'], ['{"q', 'not JSON']];
  for (const [raw, problem] of refusals) {
    assert.throws(() => requestToolArguments(raw), (error: unknown) => {
      assert.ok(error instanceof WalletRequestError, raw);
      assert.equal(error.status, 400, raw);
      assert.equal(error.message, `Tool call arguments are ${problem}: ${raw}`);
      return true;
    });
  }
  assert.deepEqual(requestToolArguments('{"city":"Paris"}'), { city: 'Paris' });
});

test('a UTF-8 text file is taken without its parameters, and one in another charset is refused with a 400', () => {
  assert.deepEqual(filePart('data:text/plain;charset=utf-8;base64,Q2Fmw6k=', 'menu.txt'), {
    type: 'file', url: 'data:text/plain;base64,Q2Fmw6k=', name: 'menu.txt',
  });
  assert.throws(() => filePart('data:text/plain;charset=iso-8859-1;base64,Q2Fm6Q==', 'menu.txt'), {
    name: 'WalletRequestError', status: 400, message: 'AI Wallet does not take text/plain;charset=iso-8859-1 files',
  });
});

test('the allowed tools offer the model only the functions they name, one required function being the choice', () => {
  const tools = ['search', 'reserve', 'cancel'].map((name) => ({ name, description: '', inputSchema: {} }));
  const use = (mode: 'auto' | 'none' | 'required' | undefined, names: string[]) => {
    const { tools: offered, toolChoice } = allowedToolUse(tools, mode, names);
    return { offered: offered?.map((tool) => tool.name), toolChoice };
  };
  assert.deepEqual(use('auto', ['cancel', 'search']), { offered: ['search', 'cancel'], toolChoice: 'auto' });
  assert.deepEqual(use('required', ['search', 'reserve']), { offered: ['search', 'reserve'], toolChoice: 'required' });
  assert.deepEqual(use('required', ['reserve']), { offered: ['reserve'], toolChoice: { name: 'reserve' } });
  assert.deepEqual(use('required', ['reserve', 'reserve']), { offered: ['reserve'], toolChoice: { name: 'reserve' } });
  assert.deepEqual(use('none', ['reserve']), { offered: ['reserve'], toolChoice: 'none' });
  assert.deepEqual(use(undefined, ['reserve']), { offered: ['reserve'], toolChoice: undefined });
});

test('an allowed tool the request does not declare is refused with a 400 that names it', () => {
  const tools = [{ name: 'search', description: '', inputSchema: {} }];
  const refused = (message: string) => ({ name: 'WalletRequestError', status: 400, message });
  assert.throws(() => allowedToolUse(tools, 'required', ['missing']),
    refused('The allowed tools name missing, which the request does not declare'));
  assert.throws(() => allowedToolUse(tools, 'auto', ['search', 'gone', 'lost']),
    refused('The allowed tools name gone, lost, which the request does not declare'));
  assert.throws(() => allowedToolUse(undefined, 'auto', ['search']),
    refused('The allowed tools name search, which the request does not declare'));
});

test('a tool choice that names a tool the request does not declare is refused with a 400 that names it', () => {
  const tools = [{ name: 'search', description: '', inputSchema: {} }];
  assert.deepEqual(declaredToolChoice(tools, { name: 'search' }), { name: 'search' });
  assert.equal(declaredToolChoice(undefined, 'required'), 'required');
  assert.equal(declaredToolChoice(tools, undefined), undefined);
  const refused = (name: string) => ({
    name: 'WalletRequestError',
    status: 400,
    message: `The tool choice names ${name}, which the request does not declare`,
  });
  assert.throws(() => declaredToolChoice(tools, { name: 'reserve' }), refused('reserve'));
  assert.throws(() => declaredToolChoice(undefined, { name: 'search' }), refused('search'));
});
