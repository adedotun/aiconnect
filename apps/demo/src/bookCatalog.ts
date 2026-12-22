// The bookshop's tiny catalog and its one search tool, shared by the tools the page serves from
// memory and by the MCP server the demo's dev server runs for the Web Components page.

import type { ToolDefinition } from '@tensorpass/aiconnect';

export interface Book {
  title: string;
  author: string;
  mood: string[];
  pages: number;
  // The colour of the book's cover on the shop's cards.
  cover: string;
}

export const BOOKS: Book[] = [
  { title: 'The Left Hand of Darkness', author: 'Ursula K. Le Guin', mood: ['thoughtful', 'cold'], pages: 304,
    cover: '#2f4b6e' },
  { title: 'Piranesi', author: 'Susanna Clarke', mood: ['dreamy', 'calm', 'mysterious'], pages: 272, cover: '#3d6b73' },
  { title: 'The Hobbit', author: 'J. R. R. Tolkien', mood: ['cosy', 'adventurous'], pages: 310, cover: '#6b4f2a' },
  { title: 'Project Hail Mary', author: 'Andy Weir', mood: ['funny', 'adventurous', 'hopeful'], pages: 496,
    cover: '#b5562d' },
  { title: 'Gilead', author: 'Marilynne Robinson', mood: ['calm', 'thoughtful', 'hopeful'], pages: 247,
    cover: '#7a6a3f' },
];

// The catalog's mood words, offered to the model as the only values of `mood`: a word outside them, such as
// cozy for the catalog's cosy, would find no book.
export const MOODS: string[] = [...new Set(BOOKS.flatMap((book) => book.mood))].sort();

// A limit above the longest book filters nothing, so the schema stops there.
const LONGEST_BOOK = Math.max(...BOOKS.map((book) => book.pages));

export const SEARCH_BOOKS = 'search_books';

export const BOOK_TOOLS: ToolDefinition[] = [
  {
    name: SEARCH_BOOKS,
    // A model asked for the whole catalog would otherwise search mood by mood (#586).
    description: 'Find books in the catalog by mood and maximum length. With no arguments it lists every book.',
    // The search only reads the catalog, so a chat with tool approval runs it with no card.
    annotations: { readOnlyHint: true },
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
  },
];

// A search's answer: the books it found, or the error the model reads when an argument has the wrong type.
export type BookSearch = { books: Book[] } | { error: string };

// The page limit the model sent. A model may write it as text, such as "300", so a numeric string counts as the
// number it names, and null or no value means any length. Any other value is an error the model reads and corrects,
// since a search without the limit would offer books longer than the visitor asked for.
export function readMaxPages(value: unknown): { maxPages: number } | { error: string } {
  if (value === undefined || value === null) {
    return { maxPages: Infinity };
  }
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof number === 'number' && Number.isFinite(number)) {
    return { maxPages: number };
  }
  return { error: `maxPages must be a number of pages, such as 300, or left out. It was ${JSON.stringify(value)}.` };
}

export function searchBooks(args: Record<string, unknown>): BookSearch {
  const limit = readMaxPages(args.maxPages);
  if ('error' in limit) {
    return limit;
  }
  const mood = typeof args.mood === 'string' ? args.mood.toLowerCase() : null;
  return { books: BOOKS.filter((book) => (!mood || book.mood.includes(mood)) && book.pages <= limit.maxPages) };
}
