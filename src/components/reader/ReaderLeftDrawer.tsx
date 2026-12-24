import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Grid2x2, ListTree, Plus, Search, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { searchPdfDocument, type PdfSearchMatch } from '../../services/pdfService';
import type { DocxHeading, TocItem } from '../../types/library';

export type LeftDrawerTab = 'toc' | 'thumbnails' | 'search';

export interface TaggedTocItem extends TocItem {
  isCustom?: boolean;
  customIdx?: number;
}

interface ReaderLeftDrawerProps {
  activeTab: LeftDrawerTab;
  onTabChange: (tab: LeftDrawerTab) => void;
  onClose: () => void;
  isPdf: boolean;
  pdf: PDFDocumentProxy | null;
  currentPage: number;
  tocItems: TaggedTocItem[];
  docxHeadings: DocxHeading[];
  onJumpToPage: (page: number) => void;
  onJumpToHeading: (headingId: string) => void;
  onAddCustomToc: (title: string, page: number) => Promise<void>;
  onDeleteCustomToc?: (index: number) => Promise<void>;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onSelectSearchMatch: (match: PdfSearchMatch) => void;
}

const ThumbnailTile: React.FC<{
  pdf: PDFDocumentProxy;
  pageNumber: number;
  active: boolean;
  onSelect: () => void;
}> = ({ pdf, pageNumber, active, onSelect }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tileRef = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = tileRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !canvasRef.current) return;
    let cancelled = false;
    const canvas = canvasRef.current;

    pdf
      .getPage(pageNumber)
      .then(async (page) => {
        if (cancelled) {
          page.cleanup();
          return;
        }
        const vp = page.getViewport({ scale: 1 });
        const scale = 120 / Math.max(1, vp.width);
        const scaled = page.getViewport({ scale });
        canvas.width = Math.max(1, Math.floor(scaled.width));
        canvas.height = Math.max(1, Math.floor(scaled.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: scaled, canvas }).promise;
        }
        page.cleanup();
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [visible, pdf, pageNumber]);

  return (
    <button
      ref={tileRef}
      type="button"
      onClick={onSelect}
      className="flex flex-col items-center gap-1.5 rounded-lg border p-2 transition-colors cursor-pointer"
      style={{
        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
        borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
      }}
    >
      <div className="w-full aspect-[3/4] bg-white rounded border overflow-hidden flex items-center justify-center">
        <canvas ref={canvasRef} className="max-w-full max-h-full object-contain" />
      </div>
      <span className="text-xs font-mono-num" style={{ color: 'var(--text-secondary)' }}>
        {pageNumber}
      </span>
    </button>
  );
};

export const ReaderLeftDrawer: React.FC<ReaderLeftDrawerProps> = ({
  activeTab,
  onTabChange,
  onClose,
  isPdf,
  pdf,
  currentPage,
  tocItems,
  docxHeadings,
  onJumpToPage,
  onJumpToHeading,
  onAddCustomToc,
  onDeleteCustomToc,
  searchQuery,
  onSearchQueryChange,
  onSelectSearchMatch,
}) => {
  const { copy } = useWorkspace();
  const [tocFilter, setTocFilter] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newPage, setNewPage] = useState(String(currentPage));

  // Search state
  const [matches, setMatches] = useState<PdfSearchMatch[]>([]);
  const [searchProgress, setSearchProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    searchAbortRef.current?.abort();
    const q = searchQuery.trim();
    if (!pdf || !q) {
      setMatches([]);
      setSearchProgress(null);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    setMatches([]);
    setSearchProgress({ done: 0, total: pdf.numPages });

    const timer = setTimeout(() => {
      void searchPdfDocument({
        pdf,
        query: q,
        signal: controller.signal,
        onProgress: (done, total) => {
          if (!controller.signal.aborted) {
            setSearchProgress(done >= total ? null : { done, total });
          }
        },
        onMatchBatch: (batch) => {
          if (!controller.signal.aborted) {
            setMatches((prev) => [...prev, ...batch]);
          }
        },
      });
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [pdf, searchQuery]);

  const flattenToc = (
    items: TaggedTocItem[],
    depth = 0
  ): Array<{ item: TaggedTocItem; depth: number; idx: number }> => {
    const out: Array<{ item: TaggedTocItem; depth: number; idx: number }> = [];
    items.forEach((it, idx) => {
      out.push({ item: it, depth, idx });
      if (it.children?.length) {
        out.push(...flattenToc(it.children as TaggedTocItem[], depth + 1));
      }
    });
    return out;
  };

  const flatToc = flattenToc(tocItems).filter(({ item }) =>
    tocFilter.trim()
      ? item.title.toLowerCase().includes(tocFilter.trim().toLowerCase())
      : true
  );

  return (
    <div
      className="glass-surface flex flex-col h-full border-y-0 border-s-0"
    >
      {/* Tabs header */}
      <div
        className="flex items-center justify-between gap-1 px-2.5 py-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={() => onTabChange('toc')}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: activeTab === 'toc' ? 'var(--accent-soft)' : 'transparent',
              color: activeTab === 'toc' ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <ListTree className="w-3.5 h-3.5" />
            <span>{copy.toc}</span>
          </button>

          {isPdf && (
            <>
              <button
                type="button"
                onClick={() => onTabChange('thumbnails')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    activeTab === 'thumbnails' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    activeTab === 'thumbnails'
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                }}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                <span>{copy.thumbnails}</span>
              </button>

              <button
                type="button"
                onClick={() => onTabChange('search')}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium min-h-[36px] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: activeTab === 'search' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    activeTab === 'search' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Search className="w-3.5 h-3.5" />
                <span>{copy.searchInBook}</span>
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={copy.close}
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:opacity-75 shrink-0"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === 'toc' && (
          <div className="space-y-3">
            {isPdf && (
              <div className="flex items-center gap-2">
                <input
                  type="search"
                  value={tocFilter}
                  onChange={(e) => setTocFilter(e.target.value)}
                  placeholder={copy.toc}
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs min-h-[36px]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setNewPage(String(currentPage));
                    setAddingChapter((v) => !v);
                  }}
                  aria-label={copy.addChapter}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border cursor-pointer"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            )}

            {addingChapter && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const p = Math.max(1, Number(newPage) || 1);
                  if (!newTitle.trim()) return;
                  await onAddCustomToc(newTitle.trim(), p);
                  setNewTitle('');
                  setAddingChapter(false);
                }}
                className="rounded-lg border p-2.5 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={copy.chapterTitle}
                  required
                  className="w-full rounded border px-2.5 py-1.5 text-xs min-h-[36px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    value={newPage}
                    onChange={(e) => setNewPage(e.target.value)}
                    placeholder={copy.chapterPage}
                    required
                    className="w-24 rounded border px-2.5 py-1.5 text-xs font-mono-num min-h-[36px]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  />
                  <button
                    type="submit"
                    className="flex-1 rounded py-1.5 text-xs font-medium min-h-[36px]"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {copy.save}
                  </button>
                </div>
              </form>
            )}

            {isPdf ? (
              flatToc.length === 0 ? (
                <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                  {copy.noToc}
                </p>
              ) : (
                <div className="space-y-0.5">
                  {flatToc.map(({ item, depth }, rowIdx) => (
                    <div key={`${item.title}-${item.page}-${rowIdx}`} className="flex items-center gap-1 group">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(item.page)}
                        className="flex-1 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors hover:opacity-80 min-h-[38px] cursor-pointer"
                        style={{
                          paddingInlineStart: `${10 + depth * 12}px`,
                          backgroundColor:
                            currentPage === item.page ? 'var(--accent-soft)' : 'transparent',
                          color:
                            currentPage === item.page
                              ? 'var(--accent-primary)'
                              : 'var(--text-primary)',
                        }}
                      >
                        <span className="truncate">{item.title}</span>
                        <span
                          className="font-mono-num shrink-0 opacity-70"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {item.page}
                        </span>
                      </button>
                      {onDeleteCustomToc && item.isCustom && typeof item.customIdx === 'number' && (
                        <button
                          type="button"
                          onClick={() => void onDeleteCustomToc(item.customIdx!)}
                          aria-label={copy.deleteAnnotation}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : docxHeadings.length === 0 ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                {copy.noToc}
              </p>
            ) : (
              <div className="space-y-0.5">
                {docxHeadings.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onJumpToHeading(h.id)}
                    className="w-full text-start rounded-lg px-2.5 py-2 text-xs hover:opacity-80 min-h-[38px] cursor-pointer truncate"
                    style={{
                      paddingInlineStart: `${10 + (h.level - 1) * 12}px`,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {h.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'thumbnails' && pdf && (
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((pageNum) => (
              <ThumbnailTile
                key={pageNum}
                pdf={pdf}
                pageNumber={pageNum}
                active={currentPage === pageNum}
                onSelect={() => onJumpToPage(pageNum)}
              />
            ))}
          </div>
        )}

        {activeTab === 'search' && isPdf && (
          <div className="space-y-3">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={copy.searchBookPlaceholder}
              autoFocus
              className="w-full rounded-lg border px-3 py-2 text-sm min-h-[40px]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />

            {searchProgress && (
              <p className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                {copy.searchingPages(searchProgress.done, searchProgress.total)}
              </p>
            )}

            {searchQuery.trim() && (
              <p className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {copy.searchMatchesCount(matches.length)}
              </p>
            )}

            <div className="space-y-1.5">
              {matches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectSearchMatch(m)}
                  className="w-full text-start rounded-lg border p-2.5 text-xs space-y-1 hover:opacity-85 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="font-mono-num font-semibold" style={{ color: 'var(--accent-primary)' }}>
                    {copy.pageShort(m.page)}
                  </div>
                  <p className="line-clamp-3 leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {m.snippet}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
