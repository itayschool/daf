import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { libraryDb } from '../db/libraryDb';
import type {
  AnnotationRecord,
  AssetRecord,
  BookBinary,
  BookMeta,
  ShelfRecord,
  WorkspacePreferences,
} from '../types/library';

export const BACKUP_FORMAT_VERSION = 1;

export interface BackupManifest {
  formatVersion: number;
  appName: string;
  exportedAt: string;
  counts: {
    books: number;
    annotations: number;
    shelves: number;
    assets: number;
  };
}

export interface BackupMetadataPayload {
  bookMeta: BookMeta[];
  annotations: AnnotationRecord[];
  shelves: ShelfRecord[];
  preferences?: WorkspacePreferences;
  assetIndex: Array<{
    id: string;
    kind: AssetRecord['kind'];
    bookId?: number;
    name?: string;
    createdAt: number;
    filePath: string;
  }>;
  documentIndex: Array<{
    bookId: number;
    contentType: 'pdf' | 'docx';
    filePath: string;
    headings: BookBinary['headings'];
  }>;
}

export async function exportLibraryZipBackup(
  preferences: WorkspacePreferences
): Promise<{ blob: Blob; filename: string; counts: BackupManifest['counts'] }> {
  const [bookMeta, books, annotations, shelves, assets] = await Promise.all([
    libraryDb.bookMeta.toArray(),
    libraryDb.books.toArray(),
    libraryDb.annotations.toArray(),
    libraryDb.shelves.toArray(),
    libraryDb.assets.toArray(),
  ]);

  const files: Record<string, Uint8Array> = {};
  const documentIndex: BackupMetadataPayload['documentIndex'] = [];
  const assetIndex: BackupMetadataPayload['assetIndex'] = [];

  for (const book of books) {
    const meta = bookMeta.find((m) => m.id === book.id);
    const contentType = meta?.contentType ?? (book.data ? 'pdf' : 'docx');
    const ext = contentType === 'pdf' ? 'pdf' : 'html';
    const filePath = `documents/${book.id}.${ext}`;
    if (contentType === 'pdf' && book.data) {
      files[filePath] = new Uint8Array(book.data);
    } else {
      files[filePath] = strToU8(book.html || '');
    }
    documentIndex.push({
      bookId: book.id,
      contentType,
      filePath,
      headings: book.headings || [],
    });
  }

  for (const asset of assets) {
    const safeId = asset.id.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filePath = `assets/${safeId}.bin`;
    const buf = await asset.blob.arrayBuffer();
    files[filePath] = new Uint8Array(buf);
    assetIndex.push({
      id: asset.id,
      kind: asset.kind,
      bookId: asset.bookId,
      name: asset.name,
      createdAt: asset.createdAt,
      filePath,
    });
  }

  const manifest: BackupManifest = {
    formatVersion: BACKUP_FORMAT_VERSION,
    appName: 'Atlas',
    exportedAt: new Date().toISOString(),
    counts: {
      books: bookMeta.length,
      annotations: annotations.length,
      shelves: shelves.length,
      assets: assets.length,
    },
  };

  const metadata: BackupMetadataPayload = {
    bookMeta,
    annotations,
    shelves,
    preferences,
    assetIndex,
    documentIndex,
  };

  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  files['metadata.json'] = strToU8(JSON.stringify(metadata));

  const zipped = zipSync(files, { level: 1 });
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  const blob = new Blob([copy.buffer], { type: 'application/zip' });
  const dateTag = new Date().toISOString().slice(0, 10);
  return {
    blob,
    filename: `atlas-library-backup-${dateTag}.zip`,
    counts: manifest.counts,
  };
}

export interface ParsedBackupPreview {
  manifest: BackupManifest;
  metadata: BackupMetadataPayload;
  rawFiles: Record<string, Uint8Array>;
  duplicateCount: number;
}

export async function parseAndValidateBackupZip(file: File): Promise<ParsedBackupPreview> {
  const buffer = await file.arrayBuffer();
  let rawFiles: Record<string, Uint8Array>;
  try {
    rawFiles = unzipSync(new Uint8Array(buffer));
  } catch {
    throw new Error('Invalid or corrupted ZIP archive.');
  }

  const manifestBytes = rawFiles['manifest.json'];
  const metadataBytes = rawFiles['metadata.json'];
  if (!manifestBytes || !metadataBytes) {
    throw new Error('Backup archive is missing manifest.json or metadata.json.');
  }

  let manifest: BackupManifest;
  let metadata: BackupMetadataPayload;
  try {
    manifest = JSON.parse(strFromU8(manifestBytes)) as BackupManifest;
    metadata = JSON.parse(strFromU8(metadataBytes)) as BackupMetadataPayload;
  } catch {
    throw new Error('Backup metadata JSON is malformed.');
  }

  if (
    typeof manifest.formatVersion !== 'number' ||
    manifest.formatVersion > BACKUP_FORMAT_VERSION ||
    !Array.isArray(metadata.bookMeta) ||
    !Array.isArray(metadata.annotations) ||
    !Array.isArray(metadata.documentIndex)
  ) {
    throw new Error('Unsupported or incomplete backup structure.');
  }

  const existingHashes = new Set(
    (await libraryDb.bookMeta.toArray()).map((b) => b.contentHash).filter(Boolean)
  );
  const duplicateCount = metadata.bookMeta.filter(
    (b) => b.contentHash && existingHashes.has(b.contentHash)
  ).length;

  return { manifest, metadata, rawFiles, duplicateCount };
}

export async function applyBackupRestore(
  preview: ParsedBackupPreview,
  mode: 'merge' | 'replace'
): Promise<{ importedBooks: number; skippedDuplicates: number; importedAnnotations: number }> {
  const { metadata, rawFiles } = preview;
  let importedBooks = 0;
  let skippedDuplicates = 0;
  let importedAnnotations = 0;

  await libraryDb.transaction(
    'rw',
    [libraryDb.bookMeta, libraryDb.books, libraryDb.annotations, libraryDb.shelves, libraryDb.assets],
    async () => {
      if (mode === 'replace') {
        await libraryDb.bookMeta.clear();
        await libraryDb.books.clear();
        await libraryDb.annotations.clear();
        await libraryDb.shelves.clear();
        await libraryDb.assets.clear();
      }

      const existingMeta = await libraryDb.bookMeta.toArray();
      const existingByHash = new Map<string, number>();
      for (const m of existingMeta) {
        if (m.contentHash && typeof m.id === 'number') {
          existingByHash.set(m.contentHash, m.id);
        }
      }

      // Restore shelves cleanly
      for (const shelf of metadata.shelves ?? []) {
        if (!shelf.name) continue;
        const found = await libraryDb.shelves.where('name').equals(shelf.name).first();
        if (!found) {
          await libraryDb.shelves.add({ name: shelf.name, createdAt: shelf.createdAt || Date.now() });
        }
      }

      const oldToNewBookId = new Map<number, number>();

      for (const meta of metadata.bookMeta) {
        const oldId = meta.id;
        if (typeof oldId !== 'number') continue;

        if (mode === 'merge' && meta.contentHash && existingByHash.has(meta.contentHash)) {
          skippedDuplicates += 1;
          continue;
        }

        const docEntry = metadata.documentIndex.find((d) => d.bookId === oldId);
        const docBytes = docEntry ? rawFiles[docEntry.filePath] : undefined;
        if (!docEntry || !docBytes) continue;

        const { id: _ignored, ...cleanMeta } = meta;
        const newBookId = await libraryDb.bookMeta.add(cleanMeta);
        oldToNewBookId.set(oldId, newBookId);

        if (docEntry.contentType === 'pdf') {
          const buf = new Uint8Array(docBytes.byteLength);
          buf.set(docBytes);
          await libraryDb.books.put({
            id: newBookId,
            data: buf.buffer,
            html: '',
            headings: docEntry.headings || [],
          });
        } else {
          await libraryDb.books.put({
            id: newBookId,
            data: null,
            html: strFromU8(docBytes),
            headings: docEntry.headings || [],
          });
        }

        importedBooks += 1;
      }

      for (const ann of metadata.annotations) {
        const newBookId = oldToNewBookId.get(ann.bookId);
        if (!newBookId) continue;
        const { id: _ignored, ...cleanAnn } = ann;
        await libraryDb.annotations.add({ ...cleanAnn, bookId: newBookId });
        importedAnnotations += 1;
      }

      for (const assetInfo of metadata.assetIndex ?? []) {
        const assetBytes = rawFiles[assetInfo.filePath];
        if (!assetBytes) continue;

        if (assetInfo.kind === 'thumb' && typeof assetInfo.bookId === 'number') {
          const newBookId = oldToNewBookId.get(assetInfo.bookId);
          if (!newBookId) continue;
          const copy = new Uint8Array(assetBytes.byteLength);
          copy.set(assetBytes);
          await libraryDb.assets.put({
            id: `thumb-${newBookId}`,
            kind: 'thumb',
            bookId: newBookId,
            blob: new Blob([copy.buffer]),
            createdAt: assetInfo.createdAt || Date.now(),
          });
        } else if (assetInfo.kind === 'wallpaper') {
          const copy = new Uint8Array(assetBytes.byteLength);
          copy.set(assetBytes);
          await libraryDb.assets.put({
            id: assetInfo.id,
            kind: 'wallpaper',
            name: assetInfo.name,
            blob: new Blob([copy.buffer]),
            createdAt: assetInfo.createdAt || Date.now(),
          });
        }
      }
    }
  );

  return { importedBooks, skippedDuplicates, importedAnnotations };
}
