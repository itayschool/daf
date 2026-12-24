import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calculator,
  Clock,
  Folder,
  Hash,
  Layers,
  Library,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { LibraryFilter } from '../../types/library';
import { CINEMA_EASE, LIQUID_SPRING } from '../glass/LiquidGlass';
import { PWAInstallButton } from '../common/PWAInstallButton';

interface NavigationRailProps {
  isNarrow: boolean;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
}

export const NavigationRail: React.FC<NavigationRailProps> = ({
  isNarrow,
  drawerOpen,
  onCloseDrawer,
}) => {
  const {
    books,
    shelves,
    filter,
    setFilter,
    route,
    setRoute,
    copy,
    preferences,
    toggleCalculator,
    calculatorWindow,
  } = useWorkspace();

  const isHe = preferences.language === 'he';
  const activeBooks = useMemo(() => books.filter((b) => b.deletedAt === null), [books]);
  const trashedCount = books.length - activeBooks.length;
  const favCount = useMemo(() => activeBooks.filter((b) => b.favorite).length, [activeBooks]);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of activeBooks) {
      for (const tag of b.tags) {
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [activeBooks]);

  const selectFilter = (next: LibraryFilter) => {
    setFilter(next);
    setRoute({ view: 'library' });
    onCloseDrawer();
  };

  const navItemClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-[14px] min-h-[42px] rounded-full cursor-pointer transition-all ${
      active
        ? 'bg-white/95 text-[var(--accent-primary)] font-bold shadow-[0_6px_22px_-4px_rgba(255,255,255,0.34)]'
        : 'font-medium text-[var(--text-primary)] hover:bg-white/14'
    }`;

  return (
    <>
      {/* Animated Floating Glass Slide-Out Drawer (Available on Desktop & Mobile) */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-50 flex bg-black/45 backdrop-blur-[6px] p-3"
            onClick={onCloseDrawer}
          >
            <motion.aside
              initial={{ x: isHe ? 320 : -320, opacity: 0.8 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: isHe ? 320 : -320, opacity: 0.7 }}
              transition={{ duration: 0.34, ease: CINEMA_EASE }}
              onClick={(e) => e.stopPropagation()}
              className="flex flex-col h-full w-[294px] max-w-[84vw] rounded-[32px] lg-popover overflow-hidden select-none"
            >
              {/* Drawer Brand Header */}
              <div className="flex items-center justify-between px-5 h-18 shrink-0">
                <button
                  type="button"
                  onClick={() => selectFilter({ kind: 'all' })}
                  className="flex items-center gap-3 min-w-0 cursor-pointer text-start"
                >
                  <span className="w-8 h-8 rounded-full bg-white text-[#040814] flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(255,255,255,0.36)]">
                    <Layers className="w-4 h-4" strokeWidth={2.2} />
                  </span>
                  <span className="font-display text-[18px] font-bold tracking-tight truncate text-[var(--text-primary)]">
                    {copy.appName}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label={copy.close}
                  className="lg-glass-orb w-9 h-9 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-6" aria-label={copy.appName}>
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => selectFilter({ kind: 'all' })}
                    className={navItemClass(route.view === 'library' && filter.kind === 'all')}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Library className="w-[18px] h-[18px] shrink-0" strokeWidth={1.9} />
                      <span className="truncate">{copy.allBooks}</span>
                    </span>
                    <span className="text-xs font-mono-num tabular-nums opacity-75">
                      {activeBooks.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectFilter({ kind: 'favorites' })}
                    className={navItemClass(route.view === 'library' && filter.kind === 'favorites')}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Star className="w-[18px] h-[18px] shrink-0" strokeWidth={1.9} />
                      <span className="truncate">{copy.favorites}</span>
                    </span>
                    <span className="text-xs font-mono-num tabular-nums opacity-75">
                      {favCount}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectFilter({ kind: 'continue' })}
                    className={navItemClass(route.view === 'library' && filter.kind === 'continue')}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Clock className="w-[18px] h-[18px] shrink-0" strokeWidth={1.9} />
                      <span className="truncate">{copy.continueReading}</span>
                    </span>
                  </button>
                </div>

                {/* Shelves */}
                <div className="space-y-2">
                  <div className="rs-section-kicker px-3 text-[var(--text-muted)]">
                    {copy.shelves}
                  </div>
                  {shelves.length === 0 ? (
                    <p className="px-3 text-xs text-[var(--text-muted)]">{copy.noShelvesYet}</p>
                  ) : (
                    <div className="space-y-1">
                      {shelves.map((s) => {
                        const count = activeBooks.filter((b) => b.shelf === s.name).length;
                        const active =
                          route.view === 'library' &&
                          filter.kind === 'shelf' &&
                          filter.shelf === s.name;
                        return (
                          <button
                            key={s.name}
                            type="button"
                            onClick={() => selectFilter({ kind: 'shelf', shelf: s.name })}
                            className={navItemClass(active)}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <Folder className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                              <span className="truncate">{s.name}</span>
                            </span>
                            <span className="text-xs font-mono-num tabular-nums opacity-75">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Tags */}
                {allTags.length > 0 && (
                  <div className="space-y-2">
                    <div className="rs-section-kicker px-3 text-[var(--text-muted)]">
                      {copy.tags}
                    </div>
                    <div className="space-y-1">
                      {allTags.map(([tag, count]) => {
                        const active =
                          route.view === 'library' && filter.kind === 'tag' && filter.tag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => selectFilter({ kind: 'tag', tag })}
                            className={navItemClass(active)}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <Hash className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                              <span className="truncate">{tag}</span>
                            </span>
                            <span className="text-xs font-mono-num tabular-nums opacity-75">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </nav>

              <div className="p-3 border-t border-[var(--separator)] space-y-1.5 shrink-0 safe-pb">
                <button
                  type="button"
                  onClick={() => selectFilter({ kind: 'trash' })}
                  className={navItemClass(route.view === 'library' && filter.kind === 'trash')}
                >
                  <span className="flex items-center gap-3">
                    <Trash2 className="w-[18px] h-[18px] shrink-0" strokeWidth={1.9} />
                    <span>{copy.trash}</span>
                  </span>
                  {trashedCount > 0 && (
                    <span className="text-xs font-mono-num tabular-nums opacity-75">
                      {trashedCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRoute({ view: 'settings', tab: 'appearance' });
                    onCloseDrawer();
                  }}
                  className={navItemClass(route.view === 'settings')}
                >
                  <span className="flex items-center gap-3">
                    <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={1.9} />
                    <span>{copy.settings}</span>
                  </span>
                </button>

                <PWAInstallButton compact />
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Floating Apple Liquid Glass Orb Dock */}
      {isNarrow && route.view !== 'reader' && (
        <div className="fixed bottom-3 inset-x-3 z-30 pointer-events-none safe-pb">
          <nav
            aria-label="Mobile navigation"
            className="pointer-events-auto lg-optical-pill rounded-full grid grid-cols-5 h-[62px] px-2 items-center gap-1 max-w-md mx-auto"
          >
            {(
              [
                {
                  id: 'library',
                  label: isHe ? 'ספרייה' : 'Library',
                  ariaLabel: copy.allBooks,
                  active: route.view === 'library' && filter.kind === 'all',
                  Icon: Library,
                  onClick: () => selectFilter({ kind: 'all' }),
                },
                {
                  id: 'fav',
                  label: copy.favorites,
                  ariaLabel: copy.favorites,
                  active: route.view === 'library' && filter.kind === 'favorites',
                  Icon: Star,
                  onClick: () => selectFilter({ kind: 'favorites' }),
                },
                {
                  id: 'recent',
                  label: isHe ? 'אחרונים' : 'Recent',
                  ariaLabel: copy.continueReading,
                  active: route.view === 'library' && filter.kind === 'continue',
                  Icon: Clock,
                  onClick: () => selectFilter({ kind: 'continue' }),
                },
                {
                  id: 'calc',
                  label: isHe ? 'מחשבון' : 'Calc',
                  ariaLabel: copy.calculator,
                  active: calculatorWindow.open && !calculatorWindow.minimized,
                  Icon: Calculator,
                  onClick: toggleCalculator,
                },
                {
                  id: 'settings',
                  label: copy.settings,
                  ariaLabel: copy.settings,
                  active: route.view === 'settings',
                  Icon: Settings,
                  onClick: () => setRoute({ view: 'settings', tab: 'appearance' }),
                },
              ] as const
            ).map(({ id, label, ariaLabel, active, Icon, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                aria-label={ariaLabel}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-12 rounded-full text-[10.5px] cursor-pointer transition-colors ${
                  active
                    ? 'text-[var(--accent-primary)] font-bold'
                    : 'text-[var(--text-primary)] font-medium opacity-85'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileDockActiveOrb"
                    transition={LIQUID_SPRING}
                    className="absolute inset-0 rounded-full bg-white/95 shadow-[0_0_20px_rgba(255,255,255,0.4)]"
                  />
                )}
                <Icon className="relative z-10 w-[18px] h-[18px]" strokeWidth={active ? 2.2 : 1.85} />
                <span className="relative z-10 truncate max-w-full px-0.5">{label}</span>
              </button>
            ))}
          </nav>
        </div>
      )}
    </>
  );
};
