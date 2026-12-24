import Dexie, { type Table } from 'dexie';
import type {
  AnnotationRecord,
  AssetRecord,
  BookBinary,
  BookMeta,
  DocxHeading,
  ShelfRecord,
  TocItem,
} from '../types/library';
import { PRESET_TOCS } from '../data/presetTocs';

export class DafLibraryDatabase extends Dexie {
  bookMeta!: Table<BookMeta, number>;
  books!: Table<BookBinary, number>;
  annotations!: Table<AnnotationRecord, number>;
  shelves!: Table<ShelfRecord, number>;
  assets!: Table<AssetRecord, string>;

  constructor() {
    super('DafLibraryDB');
    this.version(1).stores({
      bookMeta: '++id, contentHash, catalogId, deletedAt, favorite, shelf, lastOpenedAtMs, addedAtMs',
      books: 'id',
      annotations: '++id, bookId, type, page, [bookId+page], [bookId+type], createdAt',
      shelves: '++id, &name, createdAt',
      assets: 'id, kind, bookId, createdAt',
    });
  }
}

export const libraryDb = new DafLibraryDatabase();

export const BUILTIN_REFERENCES: Array<{
  catalogId: string;
  url: string;
  titleHe: string;
  titleEn: string;
}> = [
  {
    catalogId: 'BUILTIN_FORMULAS',
    url: './books/formulas.pdf',
    titleHe: 'דף נוסחאות במתמטיקה',
    titleEn: 'Mathematics Formulas Sheet',
  },
  {
    catalogId: 'BUILTIN_GEOMETRY',
    url: './books/geometry.pdf',
    titleHe: 'משפטים וכללים בגיאומטריה',
    titleEn: 'Geometry Theorems Reference',
  },
];

export async function computeContentHash(buffer: ArrayBuffer | string): Promise<string> {
  const bytes =
    typeof buffer === 'string'
      ? new TextEncoder().encode(buffer)
      : new Uint8Array(buffer);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function detectCatalogId(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.includes('math1') || lower.includes('שאלון 1') || lower.includes('מתמטיקה 1')) {
    return 'MATH1';
  }
  if (lower.includes('math2a') || lower.includes('2א')) {
    return 'MATH2A';
  }
  if (lower.includes('math2b') || lower.includes('2ב')) {
    return 'MATH2B';
  }
  return null;
}

export function getPresetToc(catalogId: string | null): TocItem[] {
  if (!catalogId) return [];
  return PRESET_TOCS[catalogId] ?? [];
}

export function isQuotaError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === 'QuotaExceededError') return true;
  if (err instanceof Error && /quota/i.test(err.message)) return true;
  return false;
}

export async function findDuplicateBook(contentHash: string): Promise<BookMeta | undefined> {
  return libraryDb.bookMeta
    .where('contentHash')
    .equals(contentHash)
    .filter((b) => b.deletedAt === null)
    .first();
}

export async function addBookWithBinary(params: {
  title: string;
  contentType: 'pdf' | 'docx';
  data: ArrayBuffer | null;
  html?: string;
  headings?: DocxHeading[];
  pageCount: number;
  byteSize: number;
  contentHash: string;
  catalogId?: string | null;
  thumbBlob?: Blob | null;
  shelf?: string;
  tags?: string[];
}): Promise<{ id: number; meta: BookMeta }> {
  const now = Date.now();
  const resolvedCatalogId = params.catalogId ?? detectCatalogId(params.title);
  const metaRecord: BookMeta = {
    title: params.title,
    displayName: params.title,
    catalogId: resolvedCatalogId,
    contentHash: params.contentHash,
    contentType: params.contentType,
    pageCount: params.pageCount,
    progressPage: 1,
    byteSize: params.byteSize,
    favorite: false,
    shelf: params.shelf ?? '',
    tags: params.tags ?? [],
    addedAtMs: now,
    lastOpenedAtMs: now,
    deletedAt: null,
    customToc: [],
  };

  let assignedId = 0;
  await libraryDb.transaction('rw', [libraryDb.bookMeta, libraryDb.books, libraryDb.assets], async () => {
    assignedId = await libraryDb.bookMeta.add(metaRecord);
    await libraryDb.books.put({
      id: assignedId,
      data: params.data,
      html: params.html ?? '',
      headings: params.headings ?? [],
    });
    if (params.thumbBlob) {
      await libraryDb.assets.put({
        id: `thumb-${assignedId}`,
        kind: 'thumb',
        bookId: assignedId,
        blob: params.thumbBlob,
        createdAt: now,
      });
    }
  });

  return { id: assignedId, meta: { ...metaRecord, id: assignedId } };
}

export async function updateBookMeta(id: number, patch: Partial<BookMeta>): Promise<void> {
  await libraryDb.bookMeta.update(id, patch);
}

export async function permanentlyDeleteBook(id: number): Promise<void> {
  await libraryDb.transaction(
    'rw',
    [libraryDb.bookMeta, libraryDb.books, libraryDb.annotations, libraryDb.assets],
    async () => {
      await libraryDb.bookMeta.delete(id);
      await libraryDb.books.delete(id);
      await libraryDb.annotations.where('bookId').equals(id).delete();
      await libraryDb.assets.where('bookId').equals(id).delete();

      const referencingBooks = await libraryDb.bookMeta
        .filter(
          (b) =>
            Array.isArray(b.associatedReferenceIds) && b.associatedReferenceIds.includes(id)
        )
        .toArray();
      for (const b of referencingBooks) {
        if (typeof b.id === 'number') {
          await libraryDb.bookMeta.update(b.id, {
            associatedReferenceIds: (b.associatedReferenceIds ?? []).filter((refId) => refId !== id),
          });
        }
      }
    }
  );
}

export async function emptyTrashPermanently(): Promise<number> {
  const trashed = await libraryDb.bookMeta.filter((b) => b.deletedAt !== null).toArray();
  const ids = trashed.map((b) => b.id).filter((id): id is number => typeof id === 'number');
  if (ids.length === 0) return 0;
  const deletedSet = new Set(ids);

  await libraryDb.transaction(
    'rw',
    [libraryDb.bookMeta, libraryDb.books, libraryDb.annotations, libraryDb.assets],
    async () => {
      for (const id of ids) {
        await libraryDb.bookMeta.delete(id);
        await libraryDb.books.delete(id);
        await libraryDb.annotations.where('bookId').equals(id).delete();
        await libraryDb.assets.where('bookId').equals(id).delete();
      }
      const referencingBooks = await libraryDb.bookMeta
        .filter(
          (b) =>
            Array.isArray(b.associatedReferenceIds) &&
            b.associatedReferenceIds.some((refId) => deletedSet.has(refId))
        )
        .toArray();
      for (const b of referencingBooks) {
        if (typeof b.id === 'number') {
          await libraryDb.bookMeta.update(b.id, {
            associatedReferenceIds: (b.associatedReferenceIds ?? []).filter(
              (refId) => !deletedSet.has(refId)
            ),
          });
        }
      }
    }
  );
  return ids.length;
}

export async function ensureShelfExists(name: string): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const existing = await libraryDb.shelves.where('name').equals(trimmed).first();
  if (!existing) {
    await libraryDb.shelves.add({ name: trimmed, createdAt: Date.now() });
  }
}

export async function saveAnnotation(record: Omit<AnnotationRecord, 'id'>): Promise<number> {
  return libraryDb.annotations.add(record);
}

export async function updateAnnotation(id: number, patch: Partial<AnnotationRecord>): Promise<void> {
  await libraryDb.annotations.update(id, { ...patch, updatedAt: Date.now() });
}

export async function deleteAnnotation(id: number): Promise<void> {
  await libraryDb.annotations.delete(id);
}

export async function migrateLegacyJotItDB(): Promise<number> {
  const flagKey = 'daf_legacy_migrated_v1';
  if (localStorage.getItem(flagKey)) return 0;

  if (!('indexedDB' in window) || typeof indexedDB.databases !== 'function') {
    localStorage.setItem(flagKey, '1');
    return 0;
  }

  try {
    const dbs = await indexedDB.databases();
    const hasLegacy = dbs.some((d) => d.name === 'JotItLibraryDB');
    if (!hasLegacy) {
      localStorage.setItem(flagKey, '1');
      return 0;
    }

    const legacyBooks = await new Promise<Array<Record<string, unknown>>>((resolve) => {
      const req = indexedDB.open('JotItLibraryDB');
      req.onerror = () => resolve([]);
      req.onsuccess = () => {
        const legacyDb = req.result;
        if (!legacyDb.objectStoreNames.contains('books')) {
          legacyDb.close();
          resolve([]);
          return;
        }
        const tx = legacyDb.transaction(['books'], 'readonly');
        const getReq = tx.objectStore('books').getAll();
        getReq.onsuccess = () => {
          legacyDb.close();
          resolve(Array.isArray(getReq.result) ? getReq.result : []);
        };
        getReq.onerror = () => {
          legacyDb.close();
          resolve([]);
        };
      };
    });

    let migratedCount = 0;
    for (const item of legacyBooks) {
      const title = String(item.displayName || item.title || 'Migrated Document');
      const contentType = item.contentType === 'docx' ? 'docx' : 'pdf';
      const data = item.data instanceof ArrayBuffer ? item.data : null;
      const html = typeof item.html === 'string' ? item.html : '';
      if (!data && !html) continue;

      const hash = await computeContentHash(data ?? html);
      const dup = await findDuplicateBook(hash);
      if (dup) continue;

      let thumbBlob: Blob | null = null;
      if (typeof item.thumb === 'string' && item.thumb.startsWith('data:')) {
        try {
          const resp = await fetch(item.thumb);
          thumbBlob = await resp.blob();
        } catch {
          thumbBlob = null;
        }
      }

      const { id } = await addBookWithBinary({
        title,
        contentType,
        data,
        html,
        pageCount: Number(item.pageCount || 0),
        byteSize: Number(item.byteSize || data?.byteLength || html.length || 0),
        contentHash: hash,
        catalogId: typeof item.catalogId === 'string' ? item.catalogId : null,
        thumbBlob,
        shelf: typeof item.folder === 'string' ? item.folder : '',
        tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
      });

      const oldBookmarks = Array.isArray(item.bookmarks) ? item.bookmarks : [];
      for (const bm of oldBookmarks) {
        const pageNum = typeof bm === 'number' ? bm : Number((bm as Record<string, unknown>)?.page || 1);
        const noteText =
          typeof bm === 'object' && bm && typeof (bm as Record<string, unknown>).note === 'string'
            ? String((bm as Record<string, unknown>).note)
            : '';
        await saveAnnotation({
          bookId: id,
          type: 'bookmark',
          page: Math.max(1, pageNum),
          rects: [],
          text: '',
          color: 'sky',
          note: noteText,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }

      migratedCount += 1;
    }

    localStorage.setItem(flagKey, '1');
    return migratedCount;
  } catch {
    return 0;
  }
}
