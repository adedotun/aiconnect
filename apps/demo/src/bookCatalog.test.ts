// The demo's book search: a page limit sent as a number or as a numeric string filters the books, and any other
// value answers an error the model can read in place of a search without the limit. The tool's description tells
// the model that a search with no arguments lists every book.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOK_TOOLS, BOOKS, readMaxPages, searchBooks } from './bookCatalog.ts';
import type { BookSearch } from './bookCatalog.ts';

function titles(found: BookSearch): string[] {
  assert.ok('books' in found);
  return found.books.map((book) => book.title);
}

test('a limit given as a number or as a numeric string keeps the books that fit it', () => {
  assert.deepEqual(titles(searchBooks({ maxPages: 300 })), ['Piranesi', 'Gilead']);
  for (const maxPages of ['300', ' 300 ', '3e2', '300.5']) {
    assert.deepEqual(titles(searchBooks({ maxPages })), ['Piranesi', 'Gilead'], maxPages);
  }
  assert.deepEqual(titles(searchBooks({ mood: 'calm', maxPages: '250' })), ['Gilead']);
});

test('no limit, or null, finds books of any length', () => {
  assert.equal(titles(searchBooks({})).length, 5);
  assert.equal(titles(searchBooks({ maxPages: null })).length, 5);
});

test('a limit that is no number is an error naming the expected type and the value sent', () => {
  for (const maxPages of ['300 pages', 'abc', '', true, [300], 'Infinity', Number.NaN, { pages: 300 }]) {
    const found = searchBooks({ maxPages });
    assert.ok('error' in found, JSON.stringify(maxPages));
    assert.match(found.error, /^maxPages must be a number of pages/);
  }
  assert.deepEqual(readMaxPages('300 pages'), {
    error: 'maxPages must be a number of pages, such as 300, or left out. It was "300 pages".',
  });
});

test('the description says that a search with no arguments lists every book', () => {
  assert.match(BOOK_TOOLS[0].description ?? '', /With no arguments it lists every book\./);
  assert.deepEqual(titles(searchBooks({})), BOOKS.map((book) => book.title));
});
