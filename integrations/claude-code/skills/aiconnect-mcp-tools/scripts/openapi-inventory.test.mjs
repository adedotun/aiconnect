// The inventory of an OpenAPI description, run as a site owner runs it: the script reads a file and prints the
// table, and a reference it cannot follow is named in the table and on stderr.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const SCRIPT = fileURLToPath(new URL('./openapi-inventory.mjs', import.meta.url));
const run = promisify(execFile);

// Prints the inventory of `spec` and gives its output with the parameters of each operation, by operation id.
async function inventoryOf(spec) {
  const folder = await mkdtemp(join(tmpdir(), 'openapi-inventory-'));
  try {
    const file = join(folder, 'openapi.json');
    await writeFile(file, JSON.stringify({ openapi: '3.0.3', info: { title: 'Bookshop', version: '1' }, ...spec }));
    const { stdout, stderr } = await run(process.execPath, [SCRIPT, file]);
    const parameters = {};
    for (const line of stdout.split('\n').filter((row) => row.startsWith('| GET') || row.startsWith('| POST'))) {
      const cells = line.split(' | ');
      parameters[cells[2]] = cells[4];
    }
    return { parameters, stderr };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

const BOOK_ID = { name: 'bookId', in: 'path', required: true, schema: { type: 'string' } };

test('a parameter written as a reference to the components reads as the parameter it names', async () => {
  const { parameters, stderr } = await inventoryOf({
    components: { parameters: { BookId: BOOK_ID } },
    paths: { '/books/{bookId}': { get: {
      operationId: 'getBook',
      parameters: [{ $ref: '#/components/parameters/BookId' }, { name: 'lang', in: 'query' }],
    } } },
  });
  assert.equal(parameters.getBook, 'bookId (path, required), lang (query)');
  assert.equal(stderr, '');
});

test('a reference on the path, and a reference to a reference, read as the parameters they name', async () => {
  const { parameters } = await inventoryOf({
    components: { parameters: {
      BookId: BOOK_ID,
      Lang: { $ref: '#/components/parameters/LangBase' },
      LangBase: { name: 'lang', in: 'query' },
    } },
    paths: { '/books/{bookId}': {
      parameters: [{ $ref: '#/components/parameters/BookId' }],
      get: { operationId: 'getBook', parameters: [{ $ref: '#/components/parameters/Lang' }] },
    } },
  });
  assert.equal(parameters.getBook, 'bookId (path, required), lang (query)');
});

test('an operation\'s parameter replaces the path\'s parameter of the same name and location', async () => {
  const { parameters } = await inventoryOf({
    components: { parameters: { Fields: { name: 'fields', in: 'query', required: true } } },
    paths: { '/books': {
      parameters: [{ name: 'fields', in: 'query' }, { name: 'fields', in: 'header' }],
      get: { operationId: 'listBooks', parameters: [{ $ref: '#/components/parameters/Fields' }] },
    } },
  });
  assert.equal(parameters.listBooks, 'fields (query, required), fields (header)');
});

test('a reference the script cannot follow, or that reaches no parameter, shows as itself and on stderr', async () => {
  const { parameters, stderr } = await inventoryOf({
    components: {
      parameters: { Loop: { $ref: '#/components/parameters/Back' }, Back: { $ref: '#/components/parameters/Loop' } },
      schemas: { Book: { type: 'object', properties: { title: { type: 'string' } } } },
    },
    paths: { '/authors': { get: {
      operationId: 'listAuthors',
      parameters: [
        { $ref: 'other.json#/Page' },
        { $ref: '#/components/parameters/Missing' },
        { $ref: '#/components/parameters/Loop' },
        { $ref: '#/components/schemas/Book' },
        { name: 'q', in: 'query' },
      ],
    } } },
  });
  assert.equal(parameters.listAuthors, '$ref other.json#/Page, $ref #/components/parameters/Missing, '
    + '$ref #/components/parameters/Loop, $ref #/components/schemas/Book, q (query)');
  assert.match(stderr, /other\.json#\/Page/);
  assert.match(stderr, /#\/components\/parameters\/Missing/);
  assert.match(stderr, /#\/components\/parameters\/Loop/);
  assert.match(stderr, /#\/components\/schemas\/Book/);
});
