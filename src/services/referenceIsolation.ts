import type { BookMeta } from '../types/library';

export const TIKTEK_BASE_URL = 'https://tiktek.com/il/heb-index.htm';

export const TIKTEK_CATALOG_URLS: Record<string, string> = {
  MATH1:
    'https://tiktek.com/il/heb-index.htm#/TKTKJgJzBmJyCFNmR8zhGG44Iq7Wy/jstb1+9Ekmv379T6Apv6OzESuR9uxY4GSt9A==',
  MATH2A:
    'https://tiktek.com/il/heb-index.htm#/TKTKJgJzBmJyCFNmR8zhGG44Iq7Wy/jstb1+9Ekmv379T6Apv6OzESuR9uxY4GSs/Q==',
  MATH2B:
    'https://tiktek.com/il/heb-index.htm#/TKTKJgJzBmJyCFNmR8zhGG44Iq7Wy/jstb1+9Ekmv379T6Apv6OzESuR9uxY4GSs8g==',
};

export function resolveTiktekUrl(book?: Pick<BookMeta, 'tiktekUrl' | 'catalogId'> | null): string {
  if (book?.tiktekUrl && isSafeHttpUrl(book.tiktekUrl)) {
    return book.tiktekUrl;
  }
  if (book?.catalogId && TIKTEK_CATALOG_URLS[book.catalogId]) {
    return TIKTEK_CATALOG_URLS[book.catalogId];
  }
  return TIKTEK_BASE_URL;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Returns ONLY books explicitly linked in `currentBook.associatedReferenceIds`.
 * A newly imported book has `associatedReferenceIds: undefined` or `[]` and will
 * NEVER automatically appear in another book's split-reference selector.
 */
export function getExplicitlyAssociatedReferenceBooks(
  currentBook: BookMeta | undefined,
  allBooks: BookMeta[]
): BookMeta[] {
  if (!currentBook || typeof currentBook.id !== 'number') return [];
  const linkedIds = Array.isArray(currentBook.associatedReferenceIds)
    ? currentBook.associatedReferenceIds
    : [];
  if (linkedIds.length === 0) return [];
  const linkedSet = new Set(linkedIds);
  return allBooks.filter(
    (b) =>
      typeof b.id === 'number' &&
      b.id !== currentBook.id &&
      b.deletedAt === null &&
      b.contentType === 'pdf' &&
      linkedSet.has(b.id)
  );
}

/**
 * Returns candidate library PDFs that can be manually linked as a reference
 * to `currentBook` (excludes self, trashed, non-PDF, and already-linked books).
 */
export function getLinkableLibraryPdfs(
  currentBook: BookMeta | undefined,
  allBooks: BookMeta[]
): BookMeta[] {
  if (!currentBook || typeof currentBook.id !== 'number') return [];
  const alreadyLinked = new Set(currentBook.associatedReferenceIds ?? []);
  return allBooks.filter(
    (b) =>
      typeof b.id === 'number' &&
      b.id !== currentBook.id &&
      b.deletedAt === null &&
      b.contentType === 'pdf' &&
      !alreadyLinked.has(b.id)
  );
}

export function computeNextAssociatedIds(
  existing: number[] | undefined,
  targetBookId: number,
  currentBookId: number,
  action: 'link' | 'unlink'
): number[] {
  const list = Array.isArray(existing) ? existing.filter((id) => id !== currentBookId) : [];
  if (action === 'unlink') {
    return list.filter((id) => id !== targetBookId);
  }
  if (targetBookId === currentBookId || list.includes(targetBookId)) {
    return list;
  }
  return [...list, targetBookId];
}
