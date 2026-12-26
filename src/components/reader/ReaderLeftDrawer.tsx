import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Check, Copy, FileInput, Grid2x2, ListTree, Plus, Search, Trash2, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { searchPdfDocument, type PdfSearchMatch } from '../../services/pdfService';
import { getTocAiPrompt, parseTocImport, TOC_IMPORT_EXAMPLE } from '../../services/tocImport';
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
  onBulkImportToc?: (items: TocItem[], replace: boolean) => Promise<void>;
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
  onBulkImportToc,
  onDeleteCustomToc,
  searchQuery,
  onSearchQueryChange,
  onSelectSearchMatch,
}) => {
  const { copy, preferences, pushToast } = useWorkspace();
  const isHe = preferences.language === 'he';
  const [tocFilter, setTocFilter] = useState('');
  const [addingChapter, setAddingChapter] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importRaw, setImportRaw] = useState('');
  const [replaceOnImport, setReplaceOnImport] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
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
        className="flex items-center justify-between gap-1 px-2 py-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-center gap-0.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onTabChange('toc')}
            title={copy.toc}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[34px] cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: activeTab === 'toc' ? 'var(--accent-soft)' : 'transparent',
              color: activeTab === 'toc' ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <ListTree className="w-3.5 h-3.5 shrink-0" />
            <span>{isHe ? 'תוכן' : copy.toc}</span>
          </button>

          {isPdf && (
            <>
              <button
                type="button"
                onClick={() => onTabChange('thumbnails')}
                title={copy.thumbnails}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[34px] cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor:
                    activeTab === 'thumbnails' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    activeTab === 'thumbnails'
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                }}
              >
                <Grid2x2 className="w-3.5 h-3.5 shrink-0" />
                <span>{copy.thumbnails}</span>
              </button>

              <button
                type="button"
                onClick={() => onTabChange('search')}
                title={copy.searchInBook}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium min-h-[34px] cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: activeTab === 'search' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    activeTab === 'search' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>{isHe ? 'חיפוש' : copy.searchInBook}</span>
              </button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={copy.close}
          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:opacity-75 shrink-0 cursor-pointer"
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
                    setImportOpen(false);
                    setAddingChapter((v) => !v);
                  }}
                  title={copy.addChapter}
                  aria-label={copy.addChapter}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border cursor-pointer"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Plus className="w-4 h-4" />
                </button>
                {onBulkImportToc && (
                  <button
                    type="button"
                    onClick={() => {
                      setAddingChapter(false);
                      setImportOpen((v) => !v);
                    }}
                    title={isHe ? 'ייבוא תוכן עניינים' : 'Import Table of Contents'}
                    aria-label={isHe ? 'ייבוא תוכן עניינים' : 'Import Table of Contents'}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: importOpen ? 'var(--accent-soft)' : 'transparent',
                      borderColor: importOpen ? 'var(--accent-primary)' : 'var(--border-hairline)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <FileInput className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {importOpen && onBulkImportToc && (() => {
              const parsed = importRaw.trim()
                ? parseTocImport(importRaw, pdf?.numPages)
                : { items: [], errors: [], rawCount: 0 };
              const aiPrompt = getTocAiPrompt(preferences.language);
              return (
                <div
                  className="rounded-xl border p-2.5 space-y-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {isHe ? 'ייבוא תוכן עניינים' : 'Import Table of Contents'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setImportOpen(false)}
                      className="opacity-70 hover:opacity-100 cursor-pointer"
                      aria-label={copy.close}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* AI Prompt Guide with one-click copy */}
                  <div
                    className="rounded-lg border p-2 space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {isHe ? 'מדריך AI מוכן להעתקה' : 'Ready-to-use AI Prompt'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(aiPrompt).then(() => {
                            setPromptCopied(true);
                            pushToast(
                              isHe ? 'הפרומפט הועתק ללוח' : 'AI prompt copied to clipboard',
                              'success'
                            );
                            setTimeout(() => setPromptCopied(false), 1800);
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {promptCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{promptCopied ? (isHe ? 'הועתק!' : 'Copied!') : (isHe ? 'העתק פרומפט' : 'Copy Prompt')}</span>
                      </button>
                    </div>
                    <p className="text-[10.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {isHe
                        ? 'הדבק את תוכן העניינים שלך ב-[הדבק כאן] ושלח ל-AI כדי לקבל פורמט נקי ללא טקסט פתיחה או סיום:'
                        : 'Replace [ADD TABLE HERE] with your raw TOC and send to an AI to get a clean copy-ready list with zero intro/outro text:'}
                    </p>
                    <pre
                      dir={isHe ? 'rtl' : 'ltr'}
                      className="max-h-24 overflow-y-auto whitespace-pre-wrap text-[10px] font-mono-num p-1.5 rounded bg-black/20"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {aiPrompt}
                    </pre>
                  </div>

                  {/* Paste TOC Input */}
                  <textarea
                    rows={4}
                    dir="auto"
                    value={importRaw}
                    onChange={(e) => setImportRaw(e.target.value)}
                    placeholder={TOC_IMPORT_EXAMPLE}
                    className="w-full rounded-lg border px-2 py-1.5 text-[11px] font-mono-num resize-y"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />

                  {importRaw.trim() && (
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-emerald-400 font-semibold">
                        {isHe
                          ? `זוהו ${parsed.items.length} פרקים`
                          : `${parsed.items.length} entries parsed`}
                      </span>
                      {parsed.errors.length > 0 && (
                        <span className="text-amber-400">
                          {isHe
                            ? `${parsed.errors.length} שורות דולגו`
                            : `${parsed.errors.length} skipped`}
                        </span>
                      )}
                    </div>
                  )}

                  <label className="flex items-center gap-2 text-[11px] cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={replaceOnImport}
                      onChange={(e) => setReplaceOnImport(e.target.checked)}
                    />
                    <span>
                      {isHe ? 'החלף תוכן עניינים מותאם קיים' : 'Replace existing custom TOC'}
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={parsed.items.length === 0}
                    onClick={async () => {
                      if (parsed.items.length === 0) return;
                      await onBulkImportToc(parsed.items, replaceOnImport);
                      setImportRaw('');
                      setImportOpen(false);
                      pushToast(
                        isHe
                          ? `יובאו ${parsed.items.length} פרקים בהצלחה`
                          : `Imported ${parsed.items.length} chapters`,
                        'success'
                      );
                    }}
                    className="w-full rounded-lg py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {isHe ? `ייבוא ${parsed.items.length || ''} פרקים` : `Import ${parsed.items.length || ''} Chapters`}
                  </button>
                </div>
              );
            })()}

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
