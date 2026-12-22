// The price and stock of WooCommerce products in the MCP tools, which carry only what each product's page shows.
// scripts/e2e.sh runs this file on the site without WooCommerce, where an entry keeps the fields it always had,
// then once it has installed WooCommerce and added the Trail Runner products, once per stock display setting of the
// shop, which it names in WP_WOOCOMMERCE: always, low_amount or no_amount. e2e/hidden-prices.php hides the price of
// the Gloves from visitors who are not signed in and the price of the Poles from everyone.

import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';

const SITE = 'http://localhost:5046';
const MCP_URL = `${SITE}/wp-json/aiconnect/v1/mcp`;
const STOCK_FORMAT = process.env.WP_WOOCOMMERCE;
// The fields of every entry, which a product's price and stock follow.
const POST_FIELDS = ['id', 'title', 'url', 'date', 'excerpt'];
const USD = { currency: 'USD' };
const IN_STOCK = { stock_status: 'in stock' };

type Entry = Record<string, unknown>;

async function callTool(
  request: APIRequestContext, name: string, args: Entry, headers: Record<string, string> = {},
): Promise<unknown> {
  const response = await request.post(MCP_URL, {
    headers,
    data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
  });
  expect(response.ok()).toBeTruthy();
  const { result } = await response.json() as { result: { content: { text: string }[] } };
  return JSON.parse(result.content[0].text);
}

// What WooCommerce adds to an entry: every field but those of a post.
function shopFields(entry: Entry): Entry {
  return Object.fromEntries(Object.entries(entry).filter(([key]) => !POST_FIELDS.includes(key) && key !== 'content'));
}

// The fields WooCommerce adds to each Trail Runner product, by title.
async function trailRunner(request: APIRequestContext, headers?: Record<string, string>): Promise<Entry> {
  const found = await callTool(request, 'search_posts', { query: 'Trail Runner', limit: 10 }, headers) as Entry[];
  return Object.fromEntries(found.map((entry) => [entry.title, shopFields(entry)]));
}

test('without WooCommerce, a post keeps the fields it always had', async ({ request }) => {
  test.skip(Boolean(STOCK_FORMAT), 'scripts/e2e.sh runs this test before it installs WooCommerce');
  const [found] = await callTool(request, 'search_posts', { query: 'starter' }) as Entry[];
  expect(Object.keys(found)).toEqual(POST_FIELDS);
  const post = await callTool(request, 'get_post', { id: found.id }) as Entry;
  expect(Object.keys(post)).toEqual([...POST_FIELDS, 'content']);
});

test('a product gives the price and stock its page shows, and none its page hides', async ({ request }) => {
  test.skip(STOCK_FORMAT !== 'always', 'scripts/e2e.sh runs this test with the stock quantity always shown');
  expect(await trailRunner(request)).toEqual({
    'Trail Runner Cap': { price: '$25.00', ...USD, ...IN_STOCK },
    'Trail Runner Shoes': {
      price: '$89.00', regular_price: '$120.00', sale_price: '$89.00', ...USD, ...IN_STOCK, stock_quantity: 14,
    },
    'Trail Runner Socks': { price: '$15.00', ...USD, stock_status: 'out of stock' },
    // A variable product and a grouped product show the range of their variations' or children's prices.
    'Trail Runner Shirt': { price: '$30.00 to $35.00', ...USD, ...IN_STOCK },
    'Trail Runner Kit': { price: '$15.00 to $25.00', ...USD, ...IN_STOCK },
    'Trail Runner Laces': { price: '$5.00', ...USD, ...IN_STOCK, stock_quantity: 2 },
    // Their pages show "Log in to see prices" and no price at all, so neither gives a price, a sale or a currency.
    'Trail Runner Gloves': { ...IN_STOCK, stock_quantity: 5 },
    'Trail Runner Poles': IN_STOCK,
  });

  const shoes = (await callTool(request, 'search_posts', { query: 'Trail Runner Shoes' }) as Entry[])[0];
  const product = await callTool(request, 'get_post', { id: shoes.id }) as Entry;
  expect(Object.keys(product)).toEqual([...POST_FIELDS, ...Object.keys(shopFields(shoes)), 'content']);
  expect(product.content).toBe('Lightweight trail running shoes with a grippy outsole for wet paths.');

  // A post of the shop's site gains nothing.
  const [post] = await callTool(request, 'search_posts', { query: 'starter' }) as Entry[];
  expect(Object.keys(post)).toEqual(POST_FIELDS);
});

test('the fields follow the user the request runs as, and the cookie alone signs no one in', async ({ page }) => {
  test.skip(STOCK_FORMAT !== 'always', 'scripts/e2e.sh runs this test with the stock quantity always shown');
  await page.goto(`${SITE}/wp-login.php`);
  await page.getByLabel('Username or Email Address').fill('admin');
  await page.getByLabel('Password', { exact: true }).fill(process.env.WP_ADMIN_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Log In' }).click();
  await page.waitForURL(/wp-admin/);

  // The chat's requests carry the cookie of a signed in visitor and no REST nonce, so WordPress runs them with no
  // user, and the Gloves' page asks that requester to log in.
  expect((await trailRunner(page.request))['Trail Runner Gloves']).toEqual({ ...IN_STOCK, stock_quantity: 5 });
  // With the nonce, the request runs as the signed in user, whose page shows the price and the sale.
  const nonce = await (await page.request.get(`${SITE}/wp-admin/admin-ajax.php?action=rest-nonce`)).text();
  expect((await trailRunner(page.request, { 'X-WP-Nonce': nonce }))['Trail Runner Gloves']).toEqual({
    price: '$30.00', regular_price: '$40.00', sale_price: '$30.00', ...USD, ...IN_STOCK, stock_quantity: 5,
  });
});

test('with the quantity shown only when low, a product gives it at or below the low stock threshold', async ({
  request,
}) => {
  test.skip(STOCK_FORMAT !== 'low_amount', 'scripts/e2e.sh runs this test with the quantity shown only when low');
  const products = await trailRunner(request);
  // The threshold is WooCommerce's default of 2: the Laces' page reads "Only 2 left in stock", the others "In stock".
  expect(products['Trail Runner Laces']).toEqual({ price: '$5.00', ...USD, ...IN_STOCK, stock_quantity: 2 });
  expect(products['Trail Runner Shoes']).toEqual({
    price: '$89.00', regular_price: '$120.00', sale_price: '$89.00', ...USD, ...IN_STOCK,
  });
  expect(products['Trail Runner Gloves']).toEqual(IN_STOCK);
});

test('with the quantity never shown, no product gives it', async ({ request }) => {
  test.skip(STOCK_FORMAT !== 'no_amount', 'scripts/e2e.sh runs this test with the quantity never shown');
  const products = await trailRunner(request);
  expect(products['Trail Runner Laces']).toEqual({ price: '$5.00', ...USD, ...IN_STOCK });
  expect(products['Trail Runner Shoes']).toEqual({
    price: '$89.00', regular_price: '$120.00', sale_price: '$89.00', ...USD, ...IN_STOCK,
  });
  expect(products['Trail Runner Socks']).toEqual({ price: '$15.00', ...USD, stock_status: 'out of stock' });
});
