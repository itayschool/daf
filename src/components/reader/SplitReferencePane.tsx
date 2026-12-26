import React, { useEffect, useMemo, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Link2,
  RotateCcw,
  Save,
  Unlink,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BUILTIN_REFERENCES, libraryDb } from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import { disposePdfDocument, loadPdfFromBuffer, loadPdfFromUrl } from '../../services/pdfService';
import {
  getExplicitlyAssociatedReferenceBooks,
  getLinkableLibraryPdfs,
  isSafeHttpUrl,
  resolveTiktekUrl,
} from '../../services/referenceIsolation';
import type { BookMeta } from '../../types/library';
import { PdfVirtualCanvas, type ZoomMode } from './PdfVirtualCanvas';

export type ReferenceSource =
  | { kind: 'builtin'; catalogId: string; url: string; title: string }
  | { kind: 'book'; bookId: number; title: string }
  | { kind: 'tiktek'; url: string; title: string }
  | { kind: 'web'; url: string; title: string };

interface SplitReferencePaneProps {
  currentBook?: BookMeta;
  source: ReferenceSource;
  paperFilter: 'original' | 'warm' | 'dark-invert';
  onChangeSource: (next: ReferenceSource) => void;
  onClose: () => void;
}

export const SplitReferencePane: React.FC<SplitReferencePaneProps> = ({
  currentBook,
  source,
  paperFilter,
  onChangeSource,
  onClose,
}) => {
  const {
    books,
    preferences,
    copy,
    associateReferenceBook,
    dissociateReferenceBook,
    saveBookTiktekUrl,
    pushToast,
  } = useWorkspace();

  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [customScale, setCustomScale] = useState(1);
  const [jumpRequest, setJumpRequest] = useState<{ page: number; nonce: number } | null>(null);
  const [linkSelectValue, setLinkSelectValue] = useState('');
  const [tiktekDraft, setTiktekDraft] = useState(() => resolveTiktekUrl(currentBook));

  // Only explicitly associated books (never arbitrary newly imported books)
  const associatedBooks = useMemo(
    () => getExplicitlyAssociatedReferenceBooks(currentBook, books),
    [currentBook, books]
  );

  const linkableBooks = useMemo(
    () => getLinkableLibraryPdfs(currentBook, books),
    [currentBook, books]
  );

  useEffect(() => {
    if (source.kind === 'tiktek') {
      setTiktekDraft(source.url || resolveTiktekUrl(currentBook));
    }
  }, [source, currentBook]);

  useEffect(() => {
    if (source.kind === 'tiktek' || source.kind === 'web') {
      setPdf(null);
      setLoading(false);
      setError('');
      return;
    }

    let cancelled = false;
    let activeDoc: PDFDocumentProxy | null = null;
    setLoading(true);
    setError('');
    setCurrentPage(1);

    (async () => {
      try {
        let loaded: PDFDocumentProxy;
        if (source.kind === 'builtin') {
          loaded = await loadPdfFromUrl(source.url);
        } else {
          const binary = await libraryDb.books.get(source.bookId);
          if (!binary?.data) throw new Error('PDF data unavailable');
          loaded = await loadPdfFromBuffer(binary.data);
        }

        if (cancelled) {
          await disposePdfDocument(loaded);
          return;
        }
        activeDoc = loaded;
        setPdf(loaded);
      } catch {
        if (!cancelled) {
          setError(copy.importError);
          setPdf(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (activeDoc) {
        void disposePdfDocument(activeDoc);
      }
    };
  }, [source, copy.importError]);

  const handleSelectChange = (val: string) => {
    if (val === 'tiktek') {
      const url = resolveTiktekUrl(currentBook);
      onChangeSource({ kind: 'tiktek', url, title: copy.tiktek });
      return;
    }
    const builtin = BUILTIN_REFERENCES.find((r) => r.catalogId === val);
    if (builtin) {
      onChangeSource({
        kind: 'builtin',
        catalogId: builtin.catalogId,
        url: builtin.url,
        title: preferences.language === 'he' ? builtin.titleHe : builtin.titleEn,
      });
      return;
    }
    const id = Number(val);
    const book = associatedBooks.find((b: BookMeta) => b.id === id);
    if (book && typeof book.id === 'number') {
      onChangeSource({
        kind: 'book',
        bookId: book.id,
        title: book.displayName || book.title,
      });
    }
  };

  const selectedValue =
    source.kind === 'builtin'
      ? source.catalogId
      : source.kind === 'tiktek'
      ? 'tiktek'
      : source.kind === 'book'
      ? String(source.bookId)
      : 'tiktek';

  const safeActiveExternalUrl =
    source.kind === 'tiktek' || source.kind === 'web'
      ? isSafeHttpUrl(source.url)
        ? source.url
        : resolveTiktekUrl(currentBook)
      : '';

  return (
    <div
      className="glass-surface flex flex-col h-full border-y-0 border-e-0 daf-anim-slide-inline"
    >
      {/* Top Reference Selector & Controls */}
      <div
        className="flex items-center justify-between gap-2 px-3 py-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <select
          value={selectedValue}
          onChange={(e) => handleSelectChange(e.target.value)}
          aria-label={copy.references}
          className="flex-1 min-w-0 rounded-xl border px-2.5 py-1.5 text-xs font-medium min-h-[36px] truncate"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        >
          {BUILTIN_REFERENCES.map((r) => (
            <option key={r.catalogId} value={r.catalogId}>
              {preferences.language === 'he' ? r.titleHe : r.titleEn}
            </option>
          ))}
          <option value="tiktek">{copy.tiktek}</option>
          {associatedBooks.map((b) => (
            <option key={b.id} value={String(b.id)}>
              {b.displayName || b.title}
            </option>
          ))}
        </select>

        {pdf && (source.kind === 'builtin' || source.kind === 'book') && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setJumpRequest({
                  page: Math.max(1, currentPage - 1),
                  nonce: Date.now(),
                })
              }
              aria-label={copy.prevPage}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
            </button>
            <span className="text-xs font-mono-num px-1" style={{ color: 'var(--text-secondary)' }}>
              {currentPage}/{pdf.numPages}
            </span>
            <button
              type="button"
              onClick={() =>
                setJumpRequest({
                  page: Math.min(pdf.numPages, currentPage + 1),
                  nonce: Date.now(),
                })
              }
              aria-label={copy.nextPage}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
            </button>

            <button
              type="button"
              onClick={() => {
                setZoomMode('custom');
                setCustomScale((s) => Math.max(0.5, s - 0.15));
              }}
              aria-label={copy.zoomOut}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomMode('custom');
                setCustomScale((s) => Math.min(2.2, s + 0.15));
              }}
              aria-label={copy.zoomIn}
              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label={copy.closeSplit}
          className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:opacity-75 shrink-0 cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Explicit Book-Scoped Reference Linking Bar */}
      {currentBook && typeof currentBook.id === 'number' && (
        <div
          className="px-3 py-2 border-b space-y-2 shrink-0 text-xs"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          {source.kind !== 'tiktek' && source.kind !== 'web' && (
            <div className="flex items-center gap-2">
              <Link2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <select
                value={linkSelectValue}
                onChange={(e) => {
                  const chosenId = Number(e.target.value);
                  setLinkSelectValue('');
                  if (!chosenId || typeof currentBook.id !== 'number') return;
                  const chosenBook = linkableBooks.find((b) => b.id === chosenId);
                  void associateReferenceBook(currentBook.id, chosenId).then(() => {
                    if (chosenBook && typeof chosenBook.id === 'number') {
                      onChangeSource({
                        kind: 'book',
                        bookId: chosenBook.id,
                        title: chosenBook.displayName || chosenBook.title,
                      });
                    }
                  });
                }}
                aria-label={copy.linkBookFromLibrary}
                className="glass-input flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs min-h-[32px]"
              >
                <option value="">{copy.linkBookFromLibrary}</option>
                {linkableBooks.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.displayName || b.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {associatedBooks.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold opacity-75" style={{ color: 'var(--text-muted)' }}>
                {preferences.language === 'he' ? 'ספרים מקושרים:' : 'Linked helper books:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {associatedBooks.map((linked) => (
                  <div
                    key={linked.id}
                    className="inline-flex items-center gap-1 rounded-full border ps-2.5 pe-1 py-0.5 max-w-full"
                    style={{
                      backgroundColor:
                        source.kind === 'book' && source.bookId === linked.id
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface)',
                      borderColor:
                        source.kind === 'book' && source.bookId === linked.id
                          ? 'var(--accent-primary)'
                          : 'var(--border-hairline)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        typeof linked.id === 'number' &&
                        onChangeSource({
                          kind: 'book',
                          bookId: linked.id,
                          title: linked.displayName || linked.title,
                        })
                      }
                      className="truncate max-w-[140px] font-medium cursor-pointer"
                    >
                      {linked.displayName || linked.title}
                    </button>
                    <button
                      type="button"
                      title={copy.unlinkBook}
                      aria-label={`${copy.unlinkBook} ${linked.displayName || linked.title}`}
                      onClick={() => {
                        if (typeof currentBook.id !== 'number' || typeof linked.id !== 'number') {
                          return;
                        }
                        const label = linked.displayName || linked.title;
                        void dissociateReferenceBook(currentBook.id, linked.id).then(() => {
                          pushToast(
                            preferences.language === 'he'
                              ? `הוסר קישור אל "${label}"`
                              : `Unlinked "${label}"`,
                            'info'
                          );
                        });
                        if (source.kind === 'book' && source.bookId === linked.id) {
                          const fallback = BUILTIN_REFERENCES[0];
                          onChangeSource({
                            kind: 'builtin',
                            catalogId: fallback.catalogId,
                            url: fallback.url,
                            title:
                              preferences.language === 'he'
                                ? fallback.titleHe
                                : fallback.titleEn,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-red-500/12 text-red-400 hover:bg-red-500/25 cursor-pointer shrink-0 transition-colors"
                    >
                      <Unlink className="w-3 h-3" />
                      <span>{preferences.language === 'he' ? 'הסר' : 'Unlink'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tiktek URL Controls Bar */}
      {source.kind === 'tiktek' && (
        <div
          className="px-3 py-2 border-b space-y-2 shrink-0 text-xs"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isSafeHttpUrl(tiktekDraft)) {
                pushToast('URL must start with https:// or http://', 'error');
                return;
              }
              onChangeSource({ kind: 'tiktek', url: tiktekDraft.trim(), title: copy.tiktek });
              if (currentBook && typeof currentBook.id === 'number') {
                void saveBookTiktekUrl(currentBook.id, tiktekDraft.trim());
                pushToast(copy.tiktekSaveUrl, 'success');
              }
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="url"
              dir="ltr"
              value={tiktekDraft}
              onChange={(e) => setTiktekDraft(e.target.value)}
              placeholder={copy.tiktekUrlPlaceholder}
              className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs min-h-[34px]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
            {currentBook && (
              <button
                type="submit"
                title={copy.tiktekSaveUrl}
                aria-label={copy.tiktekSaveUrl}
                className="min-w-[34px] min-h-[34px] px-2 inline-flex items-center justify-center rounded-lg font-medium cursor-pointer shrink-0"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-text)',
                }}
              >
                <Save className="w-3.5 h-3.5" />
              </button>
            )}
            {currentBook?.tiktekUrl && (
              <button
                type="button"
                title={copy.tiktekResetCatalog}
                aria-label={copy.tiktekResetCatalog}
                onClick={() => {
                  const defaultUrl = resolveTiktekUrl({ catalogId: currentBook.catalogId });
                  setTiktekDraft(defaultUrl);
                  onChangeSource({ kind: 'tiktek', url: defaultUrl, title: copy.tiktek });
                  if (typeof currentBook.id === 'number') {
                    void saveBookTiktekUrl(currentBook.id, undefined);
                  }
                }}
                className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg border cursor-pointer shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <a
              href={safeActiveExternalUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={copy.tiktekOpenExternal}
              className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg border font-medium shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--accent-primary)',
              }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{copy.tiktekOpenExternal}</span>
            </a>
          </form>
          <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            {copy.tiktekEmbedHint}
          </p>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 min-h-0 flex flex-col">
        {source.kind === 'tiktek' || source.kind === 'web' ? (
          <div className="flex-1 min-h-0 flex flex-col">
            {source.kind === 'web' && (
              <div
                className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-xs"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <span className="truncate font-mono-num" dir="ltr">
                  {safeActiveExternalUrl}
                </span>
                <a
                  href={safeActiveExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium shrink-0"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{copy.tiktekOpenExternal}</span>
                </a>
              </div>
            )}
            <iframe
              title={source.title}
              src={safeActiveExternalUrl}
              className="flex-1 w-full h-full border-0 bg-white"
              referrerPolicy="no-referrer-when-downgrade"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          </div>
        ) : loading ? (
          <div className="flex-1 flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
            ...
          </div>
        ) : error || !pdf ? (
          <div className="flex-1 flex items-center justify-center p-4 text-sm text-center" style={{ color: 'var(--text-secondary)' }}>
            {error}
          </div>
        ) : (
          <PdfVirtualCanvas
            pdf={pdf}
            initialPage={1}
            zoomMode={zoomMode}
            customScale={customScale}
            paperFilter={paperFilter}
            annotations={[]}
            annotationMode="select"
            activeAreaColor="amber"
            searchQuery=""
            jumpRequest={jumpRequest}
            onCurrentPageChange={setCurrentPage}
            onTextSelection={() => undefined}
            onAreaHighlightCreate={() => undefined}
            onSelectAnnotation={() => undefined}
            onPinchZoom={(nextScale) => {
              setZoomMode('custom');
              setCustomScale(nextScale);
            }}
          />
        )}
      </div>
    </div>
  );
};
