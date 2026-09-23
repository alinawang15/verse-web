import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));

import { parseGoodreadsCSV } from './goodreads-import';

// Header of a real Goodreads "Export Library" CSV.
const HEADER =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join('\n');
}

describe('parseGoodreadsCSV', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('parses a typical read row, including Excel-quoted ISBNs', () => {
    const [book] = parseGoodreadsCSV(
      csv(
        '2657,To Kill a Mockingbird,Harper Lee,"Lee, Harper",,"=""0060935464""","=""9780060935467""",5,4.26,Harper Perennial,Paperback,324,2002,1960,2026/03/14,2025/12/01,,,read,,,,1,0'
      )
    );
    expect(book).toEqual({
      title: 'To Kill a Mockingbird',
      author: 'Harper Lee',
      isbn: '0060935464',
      isbn13: '9780060935467',
      numberOfPages: 324,
      dateRead: new Date(Date.UTC(2026, 2, 14)),
      dateAdded: new Date(Date.UTC(2025, 11, 1)),
      myRating: 5,
      myReview: null,
      shelf: 'read',
      averageRating: 4.26,
      publisher: 'Harper Perennial',
      yearPublished: 2002,
    });
  });

  it('strips a leading byte-order mark so the Title header is found', () => {
    const books = parseGoodreadsCSV('﻿' + csv('1,Dune,Frank Herbert,,,,,0,4.27,,,,,,,,,,read,,,,1,0'));
    expect(books).toHaveLength(1);
    expect(books[0].title).toBe('Dune');
  });

  it('maps the exclusive shelf, defaulting unknown shelves to read', () => {
    const books = parseGoodreadsCSV(
      csv(
        '1,A,X,,,,,0,,,,,,,,,,,currently-reading,,,,0,0',
        '2,B,X,,,,,0,,,,,,,,,,,to-read,,,,0,0',
        '3,C,X,,,,,0,,,,,,,,,,,Read,,,,1,0',
        '4,D,X,,,,,0,,,,,,,,,,,did-not-finish,,,,0,0'
      )
    );
    expect(books.map((b) => b.shelf)).toEqual(['currently-reading', 'to-read', 'read', 'read']);
  });

  it('treats blank, "=" and non-numeric ISBNs as missing', () => {
    const books = parseGoodreadsCSV(
      csv(
        '1,A,X,,,"=""""","=""""",0,,,,,,,,,,,read,,,,1,0',
        '2,B,X,,,=,=,0,,,,,,,,,,,read,,,,1,0',
        '3,C,X,,,"=""080442957X""",ASIN123,0,,,,,,,,,,,read,,,,1,0'
      )
    );
    expect(books.map((b) => [b.isbn, b.isbn13])).toEqual([
      [null, null],
      [null, null],
      ['080442957X', null],
    ]);
  });

  it('only accepts ratings from 1 to 5 (Goodreads uses 0 for unrated)', () => {
    const books = parseGoodreadsCSV(
      csv('1,A,X,,,,,0,,,,,,,,,,,read,,,,1,0', '2,B,X,,,,,3,,,,,,,,,,,read,,,,1,0', '3,C,X,,,,,9,,,,,,,,,,,read,,,,1,0')
    );
    expect(books.map((b) => b.myRating)).toEqual([null, 3, null]);
  });

  it('treats zero, blank and junk page counts and years as missing', () => {
    const books = parseGoodreadsCSV(
      csv('1,A,X,,,,,0,,,,0,,,,,,,read,,,,1,0', '2,B,X,,,,,0,,,,,abc,,,,,,read,,,,1,0')
    );
    expect(books.map((b) => [b.numberOfPages, b.yearPublished])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it('accepts YYYY/MM/DD and ISO dates and ignores anything else', () => {
    const books = parseGoodreadsCSV(
      csv(
        '1,A,X,,,,,0,,,,,,,2026/3/9,2026-01-15,,,read,,,,1,0',
        '2,B,X,,,,,0,,,,,,,March 2026,,,,read,,,,1,0'
      )
    );
    expect(books[0].dateRead).toEqual(new Date(Date.UTC(2026, 2, 9)));
    expect(books[0].dateAdded).toEqual(new Date(Date.UTC(2026, 0, 15)));
    expect(books[1].dateRead).toBeNull();
    expect(books[1].dateAdded).toBeNull();
  });

  it('turns review HTML into plain text', () => {
    const [book] = parseGoodreadsCSV(
      csv('1,A,X,,,,,4,,,,,,,,,,,read,"Loved it.<br/><br/><i>Tom &amp; Jerry</i> &quot;quote&quot; &lt;3<br/><br/><br/>End",,,1,0')
    );
    expect(book.myReview).toBe('Loved it.\n\nTom & Jerry "quote" <3\n\nEnd');
  });

  it('keeps commas and newlines inside quoted fields', () => {
    const [book] = parseGoodreadsCSV(
      csv('1,"Guns, Germs, and Steel",Jared Diamond,,,,,0,,,,,,,,,,,read,"Line one\nLine two",,,1,0')
    );
    expect(book.title).toBe('Guns, Germs, and Steel');
    expect(book.myReview).toBe('Line one\nLine two');
  });

  it('skips rows without a title and blank lines', () => {
    const books = parseGoodreadsCSV(csv('1,,Nobody,,,,,0,,,,,,,,,,,read,,,,1,0', '', '2,  Real Book  ,  Someone  ,,,,,0,,,,,,,,,,,read,,,,1,0'));
    expect(books).toHaveLength(1);
    expect(books[0].title).toBe('Real Book');
    expect(books[0].author).toBe('Someone');
  });

  it('returns [] for an empty file or a header-only file', () => {
    expect(parseGoodreadsCSV('')).toEqual([]);
    expect(parseGoodreadsCSV(HEADER)).toEqual([]);
  });
});
