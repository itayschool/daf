import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Highlighter,
  MessageSquare,
  Pencil,
  PenTool,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { buildAnnotationsMarkdown, triggerTextDownload } from '../../services/markdownExport';
import {
  filterAnnotationRecords,
  formatQuoteCitation,
  type AnnotationFilterKind,
} from '../../services/readerUtils';
import type { AnnotationRecord, BookMeta, HighlightColor } from '../../types/library';

interface ReaderInspectorDrawerProps {
  book: BookMeta;
  annotations: AnnotationRecord[];
  selectedAnnotationId: number | null;
  onJumpToPage: (page: number) => void;
  onUpdateAnnotation: (id: number, patch: Partial<AnnotationRecord>) => Promise<void>;
  onDeleteAnnotation: (id: number) => Promise<void>;
  onClose: () => void;
}

const COLOR_DOTS: Array<{ id: HighlightColor; hex: string }> = [
  { id: 'amber', hex: '#FACC15' },
  { id: 'mint', hex: '#34D399' },
  { id: 'sky', hex: '#38BDF8' },
  { id: 'rose', hex: '#FB7185' },
];

export const ReaderInspectorDrawer: React.FC<ReaderInspectorDrawerProps> = ({
  book,
  annotations,
  selectedAnnotationId,
  onJumpToPage,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onClose,
}) => {
  const { copy, preferences, pushToast } = useWorkspace();
  const [editingId, setEditingId] = useState<number | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<AnnotationFilterKind>('all');
  const [colorFilter, setColorFilter] = useState<HighlightColor | null>(null);
  const [copiedId, setCopiedId] = useState<number | 'all' | null>(null);

  const sortedAll = useMemo(
    () => [...annotations].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt),
    [annotations]
  );

  const filtered = useMemo(
    () =>
      filterAnnotationRecords(annotations, {
        query,
        kind: kindFilter,
        color: colorFilter,
      }),
    [annotations, query, kindFilter, colorFilter]
  );

  const handleExport = () => {
    const md = buildAnnotationsMarkdown(book, sortedAll);
    const safeName = (book.displayName || book.title).replace(/[^\w\u0590-\u05FF-]+/g, '_');
    triggerTextDownload(`${safeName}-notes.md`, md);
  };

  const handleCopyAllMarkdown = async () => {
    try {
      const md = buildAnnotationsMarkdown(book, sortedAll);
      await navigator.clipboard.writeText(md);
      setCopiedId('all');
      pushToast(copy.copiedMarkdown, 'success');
      window.setTimeout(() => setCopiedId((prev) => (prev === 'all' ? null : prev)), 1500);
    } catch {
      handleExport();
    }
  };

  const handleCopyQuote = async (ann: AnnotationRecord) => {
    const quote = formatQuoteCitation({
      bookTitle: book.displayName || book.title,
      pageNumber: ann.page,
      selectedText: ann.text,
      note: ann.note,
      language: preferences.language,
    });
    try {
      await navigator.clipboard.writeText(quote);
      setCopiedId(ann.id ?? null);
      pushToast(copy.copiedQuote, 'success');
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      pushToast(copy.importError, 'error');
    }
  };

  return (
    <div
      className="glass-surface flex flex-col h-full border-y-0 border-e-0"
    >
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b shrink-0"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-sm font-semibold truncate">{copy.inspector}</h2>
          {sortedAll.length > 0 && (
            <span className="text-[11px] font-mono-num tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {filtered.length}/{sortedAll.length}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {sortedAll.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => void handleCopyAllMarkdown()}
                title={copy.copyAllMarkdown}
                aria-label={copy.copyAllMarkdown}
                className="inline-flex items-center justify-center rounded-lg border min-w-[34px] min-h-[34px] cursor-pointer hover:opacity-80"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: copiedId === 'all' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                {copiedId === 'all' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleExport}
                title={copy.exportMarkdown}
                aria-label={copy.exportMarkdown}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium min-h-[34px] cursor-pointer hover:opacity-80"
                style={{
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">MD</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Zotero 7 / Readwise Reader-inspired Search + Type + Color Filters */}
      {sortedAll.length > 0 && (
        <div
          className="px-3 py-2.5 border-b space-y-2 shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.filterAnnotationsPlaceholder}
              className="w-full rounded-lg border ps-8 pe-2.5 py-1.5 text-xs focus:outline-none focus:ring-1"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 text-[11px]">
              {(
                [
                  { id: 'all', label: copy.filterAll },
                  { id: 'highlights', label: copy.filterHighlights },
                  { id: 'notes', label: copy.filterNotes },
                  { id: 'bookmarks', label: copy.filterBookmarks },
                ] as const
              ).map((tab) => {
                const active = kindFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKindFilter(tab.id)}
                    aria-pressed={active}
                    className="px-2 py-1 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {COLOR_DOTS.map((c) => {
                const active = colorFilter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColorFilter((prev) => (prev === c.id ? null : c.id))}
                    aria-label={c.id}
                    aria-pressed={active}
                    className="w-3.5 h-3.5 rounded-full cursor-pointer transition-transform border"
                    style={{
                      backgroundColor: c.hex,
                      borderColor: active ? 'var(--text-primary)' : 'transparent',
                      transform: active ? 'scale(1.18)' : 'scale(1)',
                      opacity: colorFilter && !active ? 0.35 : 1,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {sortedAll.length === 0 ? (
          <div className="text-center py-10 px-4 space-y-1.5">
            <MessageSquare className="w-6 h-6 mx-auto opacity-45" style={{ color: 'var(--text-muted)' }} />
            <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
              {copy.noAnnotations}
            </p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {copy.noAnnotationsHint}
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-10 px-4 space-y-2">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {copy.emptyFilterTitle}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setKindFilter('all');
                setColorFilter(null);
              }}
              className="text-xs font-medium cursor-pointer underline"
              style={{ color: 'var(--accent-primary)' }}
            >
              {copy.clearFilter}
            </button>
          </div>
        ) : (
          filtered.map((ann) => {
            const isSelected = selectedAnnotationId === ann.id;
            const isEditing = editingId === ann.id;
            const colorHex = COLOR_DOTS.find((c) => c.id === ann.color)?.hex ?? '#FACC15';

            return (
              <div
                key={ann.id ?? ann.createdAt}
                className="rounded-lg border p-3 space-y-2 transition-colors"
                style={{
                  backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onJumpToPage(ann.page)}
                    className="inline-flex items-center gap-1.5 text-xs font-mono-num font-semibold cursor-pointer tabular-nums"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {ann.type === 'bookmark' ? (
                      <Bookmark className="w-3.5 h-3.5" fill="currentColor" />
                    ) : ann.type === 'drawing' ? (
                      <PenTool className="w-3.5 h-3.5" style={{ color: ann.strokeColor || colorHex }} />
                    ) : ann.type === 'free-highlight' ? (
                      <Highlighter className="w-3.5 h-3.5" style={{ color: ann.strokeColor || colorHex }} />
                    ) : (
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: colorHex }}
                      />
                    )}
                    <span>{copy.pageShort(ann.page)}</span>
                    {(ann.type === 'drawing' || ann.type === 'free-highlight') && (
                      <span
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded-full"
                        style={{ backgroundColor: 'var(--fill-tertiary)', color: 'var(--text-secondary)' }}
                      >
                        {ann.type === 'drawing'
                          ? preferences.language === 'he'
                            ? 'ציור'
                            : 'Drawing'
                          : preferences.language === 'he'
                            ? 'מרקר'
                            : 'Highlight'}
                        {ann.strokeWidth ? ` · ${ann.strokeWidth}px` : ''}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-0.5">
                    {ann.type !== 'bookmark' &&
                      ann.type !== 'drawing' &&
                      ann.type !== 'free-highlight' &&
                      typeof ann.id === 'number' && (
                        <div className="flex items-center gap-1 me-1">
                          {COLOR_DOTS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                typeof ann.id === 'number' &&
                                void onUpdateAnnotation(ann.id, { color: c.id })
                              }
                              aria-label={c.id}
                              className="w-3 h-3 rounded-full cursor-pointer border"
                              style={{
                                backgroundColor: c.hex,
                                borderColor:
                                  ann.color === c.id ? 'var(--text-primary)' : 'transparent',
                              }}
                            />
                          ))}
                        </div>
                      )}

                    {(ann.text || ann.note) && (
                      <button
                        type="button"
                        onClick={() => void handleCopyQuote(ann)}
                        title={copy.copyQuote}
                        aria-label={copy.copyQuote}
                        className="p-1.5 rounded hover:opacity-75 cursor-pointer"
                        style={{
                          color:
                            copiedId === ann.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {copiedId === ann.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (typeof ann.id !== 'number') return;
                        setEditingId(ann.id);
                        setNoteDraft(ann.note || '');
                      }}
                      aria-label={copy.editNote}
                      className="p-1.5 rounded hover:opacity-75 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        typeof ann.id === 'number' && void onDeleteAnnotation(ann.id)
                      }
                      aria-label={copy.deleteAnnotation}
                      className="p-1.5 rounded text-red-500 hover:opacity-75 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {ann.text && (
                  <blockquote
                    onClick={() => onJumpToPage(ann.page)}
                    className="text-xs leading-relaxed line-clamp-4 cursor-pointer px-2.5 py-1.5 rounded-md border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {ann.text}
                  </blockquote>
                )}

                {isEditing ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (typeof ann.id === 'number') {
                        await onUpdateAnnotation(ann.id, { note: noteDraft.trim() });
                      }
                      setEditingId(null);
                    }}
                    className="space-y-2"
                  >
                    <textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      rows={3}
                      autoFocus
                      className="w-full rounded-lg border px-2.5 py-2 text-xs"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded border px-2.5 py-1 text-xs cursor-pointer"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        {copy.cancel}
                      </button>
                      <button
                        type="submit"
                        className="rounded px-2.5 py-1 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        {copy.saveNote}
                      </button>
                    </div>
                  </form>
                ) : (
                  ann.note && (
                    <p
                      onClick={() => onJumpToPage(ann.page)}
                      className="text-xs leading-relaxed cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {ann.note}
                    </p>
                  )
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
