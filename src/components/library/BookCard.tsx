import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MoreHorizontal, RotateCcw, Star, Trash2 } from 'lucide-react';
import {
  BUILTIN_BUTTON_CATALOG,
  getCustomButtonsForZone,
  resolveBuiltinButton,
} from '../../data/buttonCatalog';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { BookMeta, ViewMode } from '../../types/library';
import { CINEMA_EASE } from '../glass/LiquidGlass';
import { ButtonIconGlyph, CustomButtonView } from '../common/CustomButtonRenderer';
import { BookThumb } from './BookThumb';

interface BookCardProps {
  book: BookMeta;
  viewMode: ViewMode;
  isTrashView: boolean;
  onOpen: (book: BookMeta) => void;
  onRequestRename: (book: BookMeta) => void;
  onRequestShelf: (book: BookMeta) => void;
  onRequestTags: (book: BookMeta) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const BookCard: React.FC<BookCardProps> = ({
  book,
  viewMode,
  isTrashView,
  onOpen,
  onRequestRename,
  onRequestShelf,
  onRequestTags,
}) => {
  const {
    copy,
    preferences,
    toggleFavorite,
    trashBook,
    restoreBook,
    deleteBookForever,
    executeSafeAction,
  } = useWorkspace();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    cardRef.current.style.setProperty('--mx', `${(((e.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1)}%`);
    cardRef.current.style.setProperty('--my', `${(((e.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1)}%`);
  };

  const resolvedMenuButtons = useMemo(() => {
    return BUILTIN_BUTTON_CATALOG.filter((b) => b.zone === 'book_card_menu')
      .map((s) => resolveBuiltinButton(s, preferences.buttonOverrides))
      .sort((a, b) => a.order - b.order);
  }, [preferences.buttonOverrides]);

  const customMenuButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'book_card_menu'),
    [preferences.customButtons]
  );

  const title = book.displayName || book.title;
  const pct =
    book.pageCount > 0
      ? Math.min(100, Math.max(0, Math.round((book.progressPage / book.pageCount) * 100)))
      : 0;

  const metaParts: string[] = [
    book.contentType === 'docx' ? copy.docxBadge : copy.pdfBadge,
    book.pageCount > 0
      ? copy.resumePage(book.progressPage, book.pageCount)
      : copy.pageShort(book.progressPage),
    formatBytes(book.byteSize),
  ];
  if (book.shelf) metaParts.push(book.shelf);

  const actionMenu = (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((v) => !v);
        }}
        aria-label={copy.moreActions}
        aria-expanded={menuOpen}
        className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-white/20 text-[var(--text-secondary)]"
      >
        <MoreHorizontal className="w-[18px] h-[18px]" />
      </button>

      {menuOpen && (
        <div
          className="absolute end-0 top-full mt-1.5 z-40 w-52 lg-popover rounded-[22px] p-1.5 text-[13.5px] daf-anim-pop space-y-0.5"
          style={{ color: 'var(--text-primary)' }}
          onClick={(e) => e.stopPropagation()}
        >
          {!isTrashView ? (
            <>
              {resolvedMenuButtons.map((btn) => {
                if (btn.hidden) return null;
                const label = preferences.language === 'he' ? btn.labelHe : btn.labelEn;
                const isTrashBtn = btn.id === 'card_trash';
                return (
                  <React.Fragment key={btn.id}>
                    {isTrashBtn && <div className="my-1 border-t border-[var(--separator)]" />}
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        if (btn.id === 'card_rename') onRequestRename(book);
                        else if (btn.id === 'card_shelf') onRequestShelf(book);
                        else if (btn.id === 'card_tags') onRequestTags(book);
                        else if (btn.id === 'card_trash' && typeof book.id === 'number') {
                          void trashBook(book.id);
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full hover:bg-white/15 min-h-[36px] cursor-pointer transition-colors ${
                        isTrashBtn ? 'text-red-400' : ''
                      }`}
                      style={{
                        backgroundColor: btn.bgColor || undefined,
                        color: isTrashBtn ? undefined : btn.textColor || 'var(--text-primary)',
                      }}
                    >
                      <ButtonIconGlyph icon={btn.icon} />
                      <span className="truncate">{label}</span>
                    </button>
                  </React.Fragment>
                );
              })}

              {customMenuButtons.length > 0 && (
                <>
                  <div className="my-1 border-t border-[var(--separator)]" />
                  {customMenuButtons.map((btn) => (
                    <CustomButtonView
                      key={btn.id}
                      fullWidth
                      label={preferences.language === 'he' ? btn.labelHe : btn.labelEn}
                      icon={btn.icon}
                      bgColor={btn.bgColor}
                      textColor={btn.textColor}
                      borderColor={btn.borderColor}
                      size={btn.size}
                      shape={btn.shape}
                      shortcut={btn.shortcut}
                      onClick={() => {
                        setMenuOpen(false);
                        executeSafeAction(btn.action, book);
                      }}
                    />
                  ))}
                </>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (typeof book.id === 'number') void restoreBook(book.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full hover:bg-white/15 min-h-[36px] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="truncate">{copy.restore}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (typeof book.id === 'number') void deleteBookForever(book.id);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-start rounded-full text-red-400 hover:bg-red-500/15 min-h-[36px] cursor-pointer"
              >
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{copy.deleteForever}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  if (viewMode === 'list') {
    return (
      <div className="flex items-center gap-3 px-4 py-3 border-b last:border-b-0 border-[var(--separator)] transition-colors hover:bg-white/10">
        <button
          type="button"
          onClick={() => !isTrashView && onOpen(book)}
          className="group flex items-center gap-3.5 flex-1 min-w-0 text-start cursor-pointer min-h-[52px]"
        >
          <div className="w-11 h-14 rounded-[12px] border border-white/25 overflow-hidden shrink-0">
            <BookThumb
              bookId={book.id}
              contentType={book.contentType}
              title={title}
              compact
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display text-[14.5px] font-bold truncate text-[var(--text-primary)]">
              {title}
            </div>
            <div className="text-xs truncate mt-0.5 tabular-nums text-[var(--text-muted)]">
              {metaParts.join(' · ')}
              {book.tags.length > 0 ? ` · ${book.tags.join(', ')}` : ''}
            </div>
          </div>
        </button>

        <div className="hidden sm:flex items-center gap-2.5 w-28 shrink-0">
          <div className="flex-1 lg-slider-track h-2">
            <div className="lg-slider-fill" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[11px] font-mono-num w-8 text-end tabular-nums text-[var(--text-muted)]">
            {pct}%
          </span>
        </div>

        {!isTrashView && (
          <button
            type="button"
            onClick={() => void toggleFavorite(book)}
            aria-label={book.favorite ? copy.unfavorite : copy.favorite}
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-white/20"
            style={{ color: book.favorite ? '#FFD60A' : 'var(--text-muted)' }}
          >
            <Star className="w-4 h-4" fill={book.favorite ? 'currentColor' : 'none'} />
          </button>
        )}

        {actionMenu}
      </div>
    );
  }

  return (
    <motion.article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.45, ease: CINEMA_EASE }}
      className="group relative flex flex-col glass-card glass-card-interactive lg-glare-host p-2.5 gap-2.5"
    >
      <button
        type="button"
        onClick={() => !isTrashView && onOpen(book)}
        className="text-start cursor-pointer flex-1 flex flex-col focus-visible:outline-none gap-3"
      >
        <div className="relative w-full aspect-[3/4] overflow-hidden rounded-[20px] border border-white/25">
          <BookThumb bookId={book.id} contentType={book.contentType} title={title} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/45 to-transparent" />
          <span className="absolute bottom-2.5 start-2.5 rounded-full bg-white/90 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#0A1830] shadow-sm">
            {book.contentType === 'docx' ? copy.docxBadge : copy.pdfBadge}
          </span>
        </div>

        <div className="px-1.5 flex-1 flex flex-col justify-between gap-2.5 w-full">
          <div>
            <h3 className="font-display text-[14.5px] font-bold leading-snug line-clamp-2 text-[var(--text-primary)]">
              {title}
            </h3>
            <p className="text-[11.5px] mt-1 truncate tabular-nums text-[var(--text-muted)]">
              {metaParts.slice(1, 3).join(' · ')}
            </p>
            {(book.shelf || book.tags.length > 0) && (
              <p className="text-[11.5px] mt-0.5 truncate text-[var(--text-secondary)]">
                {[book.shelf, ...book.tags].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <div className="flex-1 lg-slider-track h-2">
              <div className="lg-slider-fill" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-[11px] font-mono-num tabular-nums text-[var(--text-muted)]">
              {pct}%
            </span>
          </div>
        </div>
      </button>

      <div className="flex items-center justify-between gap-1 px-1">
        {!isTrashView ? (
          <button
            type="button"
            onClick={() => void toggleFavorite(book)}
            aria-label={book.favorite ? copy.unfavorite : copy.favorite}
            className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-white/20"
            style={{ color: book.favorite ? '#FFD60A' : 'var(--text-muted)' }}
          >
            <Star className="w-4 h-4" fill={book.favorite ? 'currentColor' : 'none'} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => typeof book.id === 'number' && void restoreBook(book.id)}
            className="text-xs font-semibold px-3 h-8 rounded-full cursor-pointer hover:bg-white/20 text-[var(--accent-primary)]"
          >
            {copy.restore}
          </button>
        )}
        {actionMenu}
      </div>

      <span aria-hidden="true" className="lg-specular-glare" />
    </motion.article>
  );
};
