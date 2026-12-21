// The bookshop's catalog and its one search tool, which the MCP server of server.mjs serves to the chat.

export const BOOKS = [
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', mood: ['thoughtful', 'cold'], pages: 304 },
  { title: 'Piranesi', author: 'Susanna Clarke', mood: ['dreamy', 'calm', 'mysterious'], pages: 272 },
  { title: 'The Hobbit', author: 'J. R. R. Tolkien', mood: ['cosy', 'adventurous'], pages: 310 },
  { title: 'Project Hail Mary', author: 'Andy Weir', mood: ['funny', 'adventurous', 'hopeful'], pages: 496 },
  { title: 'Gilead', author: 'Marilynne Robinson', mood: ['calm', 'thoughtful', 'hopeful'], pages: 247 },
];

// The catalog's mood words, offered to the model as the only values of `mood`: a word outside them, such as
// cozy for the catalog's cosy, would find no book.
export const MOODS = [...new Set(BOOKS.flatMap((book) => book.mood))].sort();

// A limit above the longest book filters nothing, so the schema stops there.
const LONGEST_BOOK = Math.max(...BOOKS.map((book) => book.pages));

export const SEARCH_BOOKS = 'search_books';

export const BOOK_TOOLS = [
  {
    name: SEARCH_BOOKS,
    // A model asked for the whole catalog would otherwise search mood by mood (#586).
    description: 'Find books in the catalog by mood and maximum length. With no arguments it lists every book.',
    inputSchema: {
      type: 'object',
      properties: {
        mood: { type: 'string', enum: MOODS, description: 'The mood the visitor asks for. Leave it out for any mood.' },
        maxPages: {
          type: 'number',
          maximum: LONGEST_BOOK,
          description: 'The most pages a book may have. Leave it out for any length.',
        },
      },
    },
    // readOnlyHint tells an MCP client that the search only reads the catalog, so the client may run it without
    // asking the visitor first.
    annotations: { readOnlyHint: true },
  },
];

// The page limit the model sent. A model may write it as text, such as "300", so a numeric string counts as the
// number it names, and null or no value means any length. Any other value is an error the model reads and corrects,
// since a search without the limit would offer books longer than the visitor asked for.
export function readMaxPages(value) {
  if (value === undefined || value === null) {
    return { maxPages: Infinity };
  }
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number === 'number' && Number.isFinite(number)) {
    return { maxPages: number };
  }
  return { error: `maxPages must be a number of pages, such as 300, or left out. It was ${JSON.stringify(value)}.` };
}

// The books of the mood and the page limit, or the error the model reads when maxPages is not a number.
export function searchBooks(args) {
  const limit = readMaxPages(args.maxPages);
  if ('error' in limit) {
    return limit;
  }
  const mood = typeof args.mood === 'string' ? args.mood.toLowerCase() : null;
  return { books: BOOKS.filter((book) => (!mood || book.mood.includes(mood)) && book.pages <= limit.maxPages) };
}
