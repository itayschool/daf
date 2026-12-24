import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Compass,
  Contrast,
  ExternalLink,
  FilePlus2,
  FunctionSquare,
  Keyboard,
  Languages,
  LayoutGrid,
  List,
  Moon,
  Palette,
  Play,
  Plus,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BUILTIN_BUTTON_CATALOG,
  getCustomButtonsForZone,
  resolveBuiltinButton,
} from '../../data/buttonCatalog';
import { BUNDLED_WALLPAPERS } from '../../data/themes';
import { BUILTIN_REFERENCES } from '../../db/libraryDb';
import { useWorkspace } from '../../context/WorkspaceContext';
import { TIKTEK_BASE_URL } from '../../services/referenceIsolation';
import { computeReadingPercent, estimateReadingMinutes } from '../../services/readerUtils';
import { getWallpaperThumbPath, stripWallpaperExtension } from '../../services/wallpaperUtils';
import type { BookMeta, SortBy } from '../../types/library';
import {
  CINEMA_EASE,
  CinemaReveal,
  LIQUID_SPRING,
  LiquidFocusPill,
  LiquidOrb,
  LiquidSlider,
  LiquidSurface,
} from '../glass/LiquidGlass';
import { ButtonIconGlyph, CustomButtonView } from '../common/CustomButtonRenderer';
import { ModalDialog } from '../common/ModalDialog';
import { BookCard } from './BookCard';
import { BookThumb } from './BookThumb';

interface LibraryViewProps {
  onOpenBuiltinReference: (catalogId: string, url: string, title: string) => void;
}

interface HeroSlide {
  id: string;
  chipLabel: string;
  kicker: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  secondaryLabel: string;
  onPrimary: () => void;
  onSecondary: () => void;
}

const REF_ICONS: Array<React.ComponentType<{ className?: string; strokeWidth?: number }>> = [
  FunctionSquare,
  Compass,
];

export const LibraryView: React.FC<LibraryViewProps> = ({ onOpenBuiltinReference }) => {
  const {
    books,
    shelves,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    preferences,
    updatePreferences,
    toggleLanguage,
    allThemes,
    activeTheme,
    copy,
    openBookReader,
    importFiles,
    isImporting,
    isLoadingLibrary,
    renameBook,
    assignShelf,
    updateTags,
    createShelf,
    emptyTrash,
    executeSafeAction,
    setBuiltinRefModal,
    setRoute,
    setShortcutsModalOpen,
    calculatorWindow,
    toggleCalculator,
    openCalculator,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  // Modals state
  const [renameTarget, setRenameTarget] = useState<BookMeta | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [shelfTarget, setShelfTarget] = useState<BookMeta | null>(null);
  const [shelfDraft, setShelfDraft] = useState('');
  const [tagsTarget, setTagsTarget] = useState<BookMeta | null>(null);
  const [tagsDraft, setTagsDraft] = useState('');
  const [newShelfOpen, setNewShelfOpen] = useState(false);
  const [newShelfName, setNewShelfName] = useState('');
  const [confirmEmptyTrashOpen, setConfirmEmptyTrashOpen] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'reading' | 'pdf' | 'docx'>('all');

  const isHe = preferences.language === 'he';
  const ForwardArrow = isHe ? ArrowLeft : ArrowRight;

  const activeBooks = useMemo(() => books.filter((b) => b.deletedAt === null), [books]);
  const trashedBooks = useMemo(() => books.filter((b) => b.deletedAt !== null), [books]);

  const resolvedNewShelfBtn = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_new_shelf')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const customToolbarButtons = useMemo(
    () => getCustomButtonsForZone(preferences.customButtons, 'library_toolbar'),
    [preferences.customButtons]
  );

  const continueBook = useMemo(() => {
    return [...activeBooks].sort((a, b) => (b.lastOpenedAtMs || b.addedAtMs) - (a.lastOpenedAtMs || a.addedAtMs))[0] ?? null;
  }, [activeBooks]);

  const heroSlides = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];

    if (continueBook && typeof continueBook.id === 'number') {
      const pct = computeReadingPercent(continueBook.progressPage, continueBook.pageCount);
      slides.push({
        id: `book-${continueBook.id}`,
        chipLabel: isHe ? 'המשך קריאה' : 'Resume',
        kicker: isHe ? `ספר אחרון · ${pct}%` : `LAST READ · ${pct}%`,
        title: continueBook.displayName || continueBook.title,
        subtitle: copy.resumePage(continueBook.progressPage, continueBook.pageCount),
        ctaLabel: copy.openBook,
        secondaryLabel: isHe ? 'לכל הספרייה' : 'Browse Library',
        onPrimary: () => openBookReader(continueBook.id!),
        onSecondary: () => catalogRef.current?.scrollIntoView({ behavior: 'smooth' }),
      });
    }

    slides.push({
      id: 'atlas-cinema',
      chipLabel: 'Atlas',
      kicker: isHe ? 'ספריית לימוד · מהדורת זכוכית' : 'STUDY LIBRARY · OPTICAL EDITION',
      title: isHe ? 'לקרוא, לחשב, להבין.' : 'Read. Solve. Command.',
      subtitle: isHe
        ? 'מרחב לימוד קולנועי ל-PDF ו-Word עם מחשבון מדעי Casio fx-991ES PLUS, נוסחאות מובנות וממשק Liquid Glass שקוף.'
        : 'A cinematic workspace for PDF and Word with a built-in Casio fx-991ES PLUS scientific calculator, live references, and refractive Liquid Glass.',
      ctaLabel: copy.addDocument,
      secondaryLabel: copy.calculator,
      onPrimary: () => fileInputRef.current?.click(),
      onSecondary: () => openCalculator(),
    });

    const firstRef = BUILTIN_REFERENCES[0];
    if (firstRef) {
      const label = isHe ? firstRef.titleHe : firstRef.titleEn;
      slides.push({
        id: 'formulas',
        chipLabel: isHe ? 'נוסחאות' : 'Formulas',
        kicker: isHe ? 'עזר מובנה · PDF' : 'BUILTIN REFERENCE · PDF',
        title: label,
        subtitle: isHe
          ? 'פתח את דף הנוסחאות הרשמי ישירות לצד התרגול או במסך מלא עם חיפוש מהיר.'
          : 'Open the official formula sheet side-by-side in split view or fullscreen with instant search.',
        ctaLabel: isHe ? 'פתיחת נוסחאות' : 'Open Formulas',
        secondaryLabel: copy.calculator,
        onPrimary: () => onOpenBuiltinReference(firstRef.catalogId, firstRef.url, label),
        onSecondary: () => openCalculator(),
      });
    }

    slides.push({
      id: 'casio',
      chipLabel: 'fx-991ES',
      kicker: isHe ? 'מחשבון מדעי מלא' : 'SCIENTIFIC ENGINE',
      title: 'Casio fx-991ES PLUS',
      subtitle: isHe
        ? 'חלון צף עצמאי שניתן לגרור, לשנות גודל, לחשב משוואות, מטריצות, סטטיסטיקה ווקטורים.'
        : 'Independent floating window with dragging, 8-edge resizing, equations, matrices, vectors, and statistics.',
      ctaLabel: isHe ? 'פתח מחשבון' : 'Launch Calculator',
      secondaryLabel: isHe ? 'פתיחת תיקתק' : 'Open Tiktek',
      onPrimary: () => openCalculator(),
      onSecondary: () =>
        setBuiltinRefModal({
          url: TIKTEK_BASE_URL,
          title: copy.tiktek,
          isExternalWeb: true,
        }),
    });

    return slides;
  }, [
    continueBook,
    copy,
    isHe,
    onOpenBuiltinReference,
    openBookReader,
    openCalculator,
    setBuiltinRefModal,
  ]);

  const safeHeroIndex = heroIndex % heroSlides.length;
  const activeSlide = heroSlides[safeHeroIndex];

  useEffect(() => {
    if (preferences.reduceMotion || heroPaused) return;
    const timer = window.setInterval(() => {
      setHeroIndex((i) => (i + 1) % heroSlides.length);
    }, 8500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length, preferences.reduceMotion, heroPaused]);

  const favCount = useMemo(
    () => activeBooks.filter((b) => b.favorite).length,
    [activeBooks]
  );
  const inProgressCount = useMemo(
    () =>
      activeBooks.filter(
        (b) => b.progressPage > 1 && (b.pageCount === 0 || b.progressPage < b.pageCount)
      ).length,
    [activeBooks]
  );

  const filteredBooks = useMemo(() => {
    let list = filter.kind === 'trash' ? [...trashedBooks] : [...activeBooks];

    if (filter.kind === 'favorites') {
      list = list.filter((b) => b.favorite);
    } else if (filter.kind === 'continue') {
      list = list.filter((b) => b.progressPage > 1);
    } else if (filter.kind === 'shelf') {
      list = list.filter((b) => b.shelf === filter.shelf);
    } else if (filter.kind === 'tag') {
      list = list.filter((b) => b.tags.includes(filter.tag));
    }

    if (typeFilter === 'reading') {
      list = list.filter(
        (b) => b.progressPage > 1 && (b.pageCount === 0 || b.progressPage < b.pageCount)
      );
    } else if (typeFilter === 'pdf') {
      list = list.filter((b) => b.contentType === 'pdf');
    } else if (typeFilter === 'docx') {
      list = list.filter((b) => b.contentType === 'docx');
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((b) => {
        const title = (b.displayName || b.title).toLowerCase();
        const shelf = (b.shelf || '').toLowerCase();
        const tags = b.tags.join(' ').toLowerCase();
        return title.includes(q) || shelf.includes(q) || tags.includes(q);
      });
    }

    list.sort((a, b) => {
      switch (preferences.sortBy) {
        case 'title':
          return (a.displayName || a.title).localeCompare(b.displayName || b.title);
        case 'added':
          return b.addedAtMs - a.addedAtMs;
        case 'progress': {
          const pa = a.pageCount > 0 ? a.progressPage / a.pageCount : 0;
          const pb = b.pageCount > 0 ? b.progressPage / b.pageCount : 0;
          return pb - pa;
        }
        case 'recent':
        default:
          return b.lastOpenedAtMs - a.lastOpenedAtMs;
      }
    });

    return list;
  }, [activeBooks, trashedBooks, filter, typeFilter, searchQuery, preferences.sortBy]);

  const sectionHeading = useMemo(() => {
    switch (filter.kind) {
      case 'favorites':
        return copy.favorites;
      case 'continue':
        return copy.continueReading;
      case 'trash':
        return copy.trash;
      case 'shelf':
        return filter.shelf;
      case 'tag':
        return `#${filter.tag}`;
      case 'all':
      default:
        return isHe ? 'הספרייה שלך' : 'Your Library';
    }
  }, [filter, copy, isHe]);

  const cycleTheme = () => {
    const idx = allThemes.findIndex((t) => t.id === activeTheme.id);
    const next = allThemes[(idx + 1) % allThemes.length];
    if (next) {
      updatePreferences({
        themeId: next.id,
        wallpaperId: next.recommendedWallpaper || preferences.wallpaperId,
      });
    }
  };

  const toggleLightDark = () => {
    const targetId = activeTheme.tokens.isDark ? 'liquid-frost' : 'obsidian-glass';
    const target = allThemes.find((t) => t.id === targetId);
    if (target) {
      updatePreferences({
        themeId: target.id,
        wallpaperId: target.recommendedWallpaper || preferences.wallpaperId,
        wallpaperDim: target.tokens.isDark ? 18 : 10,
      });
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      await importFiles(e.dataTransfer.files);
    }
  };

  const calcActive = calculatorWindow.open && !calculatorWindow.minimized;
  const isFilteredView = filter.kind !== 'all' || Boolean(searchQuery.trim());

  return (
    <div
      className="relative flex-1"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Full-Screen Refractive Drag & Drop Overlay */}
      <AnimatePresence>
        {isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-md p-6 pointer-events-none"
            aria-live="polite"
          >
            <div className="lg-optical-panel rounded-[36px] max-w-md w-full border-2 border-dashed border-white/75 p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_28px_rgba(255,255,255,0.45)]">
                <Upload className="w-7 h-7" />
              </div>
              <p className="font-display text-xl font-bold text-white">{copy.dropFilesOverlay}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ══════════════════════════════════════════════════════════════
          1. FULL-BLEED ROCKSTAR HERO STAGE + LIVE APPLE LIQUID GLASS DECK
         ══════════════════════════════════════════════════════════════ */}
      {!isFilteredView && (
        <section
          className="relative min-h-[82svh] flex items-center pt-24 sm:pt-28 pb-12 sm:pb-16"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onFocus={() => setHeroPaused(true)}
          onBlur={() => setHeroPaused(false)}
        >
          <div className="mx-auto w-full max-w-[1440px] px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
              {/* Start Side: Cinematic Carousel Stage */}
              <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={activeSlide.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, ease: CINEMA_EASE }}
                    className="space-y-5"
                  >
                    <p className="rs-section-kicker hero-copy-halo text-[var(--text-secondary)]">
                      {activeSlide.kicker}
                    </p>
                    <h1 className="rs-hero-title hero-copy-halo text-[clamp(2.85rem,6.6vw,5.6rem)] text-[var(--text-primary)]">
                      {activeSlide.title}
                    </h1>
                    <p className="hero-copy-halo text-[16px] sm:text-[18px] leading-relaxed max-w-xl text-[var(--text-secondary)]">
                      {activeSlide.subtitle}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <motion.button
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.95 }}
                        transition={LIQUID_SPRING}
                        type="button"
                        disabled={isImporting}
                        onClick={activeSlide.onPrimary}
                        className="glass-tile-primary h-12 rounded-full px-7 inline-flex items-center gap-2.5 text-[14.5px] cursor-pointer"
                      >
                        <span>{activeSlide.ctaLabel}</span>
                        <ForwardArrow className="w-4 h-4" strokeWidth={2.4} />
                      </motion.button>

                      <motion.button
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.95 }}
                        transition={LIQUID_SPRING}
                        type="button"
                        onClick={activeSlide.onSecondary}
                        className="lg-optical-pill h-12 rounded-full px-6 inline-flex items-center gap-2 text-[14.5px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors"
                      >
                        <span>{activeSlide.secondaryLabel}</span>
                      </motion.button>
                    </div>
                  </motion.div>
                </AnimatePresence>

                {/* Hero Carousel Selector Chips + Prev/Next Orbs */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <LiquidOrb
                    size="sm"
                    label={isHe ? 'שקופית קודמת' : 'Previous slide'}
                    onClick={() =>
                      setHeroIndex((i) => (i - 1 + heroSlides.length) % heroSlides.length)
                    }
                    className="h-9 w-9"
                  >
                    {isHe ? (
                      <ChevronRight className="w-4 h-4" />
                    ) : (
                      <ChevronLeft className="w-4 h-4" />
                    )}
                  </LiquidOrb>
                  {heroSlides.map((slide, idx) => {
                    const active = idx === safeHeroIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setHeroIndex(idx)}
                        className={`relative h-9 px-4 rounded-full text-[12.5px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? ''
                            : 'lg-optical-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                        style={active ? { color: 'var(--accent-primary)' } : undefined}
                      >
                        {active && (
                          <motion.span
                            layoutId="heroSlideChipActive"
                            transition={LIQUID_SPRING}
                            className="absolute inset-0 rounded-full bg-white shadow-[0_0_24px_rgba(255,255,255,0.42)]"
                          />
                        )}
                        <span className="relative z-10">{slide.chipLabel}</span>
                      </button>
                    );
                  })}
                  <LiquidOrb
                    size="sm"
                    label={isHe ? 'שקופית הבאה' : 'Next slide'}
                    onClick={() => setHeroIndex((i) => (i + 1) % heroSlides.length)}
                    className="h-9 w-9"
                  >
                    {isHe ? (
                      <ChevronLeft className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </LiquidOrb>
                </div>
              </div>

              {/* End Side: Live Apple Liquid Glass Control Center Deck (Ref: attached image!) */}
              <motion.div
                initial={{ opacity: 0, y: 26, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.12, ease: CINEMA_EASE }}
                className="lg:col-span-5 flex justify-center lg:justify-end"
              >
                <div className="w-full max-w-[392px] space-y-3">
                  {/* Row 1: Focus Pill + 2 Pure-White Active Orbs  |  Now Reading Glass Tile */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-3">
                      <LiquidFocusPill
                        active
                        icon={<Palette className="w-[17px] h-[17px]" strokeWidth={2.2} />}
                        title={isHe ? activeTheme.nameHe : activeTheme.nameEn}
                        subtitle={isHe ? 'ערכת זכוכית' : 'Glass Theme'}
                        onClick={cycleTheme}
                      />

                      <div className="grid grid-cols-2 gap-3">
                        <LiquidOrb
                          active={!activeTheme.tokens.isDark}
                          label={isHe ? 'בהיר / כהה' : 'Light / Dark'}
                          onClick={toggleLightDark}
                          className="w-full h-[54px] rounded-full"
                        >
                          {activeTheme.tokens.isDark ? (
                            <Moon className="w-5 h-5" strokeWidth={2} />
                          ) : (
                            <Sun className="w-5 h-5" strokeWidth={2} />
                          )}
                        </LiquidOrb>
                        <LiquidOrb
                          active={calcActive}
                          label={copy.calculator}
                          onClick={toggleCalculator}
                          className="w-full h-[54px] rounded-full"
                        >
                          <Calculator className="w-5 h-5" strokeWidth={2} />
                        </LiquidOrb>
                      </div>
                    </div>

                    {/* Glass Media / Now Reading Tile */}
                    <LiquidSurface
                      variant="panel"
                      className="rounded-[28px] p-3.5 flex flex-col justify-between min-h-[126px]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-12 h-12 rounded-[14px] overflow-hidden border border-white/35 bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] shrink-0 shadow-md">
                          {preferences.wallpaperId &&
                          preferences.wallpaperId.startsWith('./wallpapers/') ? (
                            <img
                              src={encodeURI(getWallpaperThumbPath(preferences.wallpaperId))}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <BookOpen className="w-5 h-5 m-3.5 text-white" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (continueBook && typeof continueBook.id === 'number') {
                              openBookReader(continueBook.id);
                            } else {
                              fileInputRef.current?.click();
                            }
                          }}
                          aria-label={continueBook ? copy.openBook : copy.addDocument}
                          className="w-9 h-9 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.42)] hover:scale-105 active:scale-95 transition-transform"
                        >
                          {continueBook ? (
                            <Play className="w-4 h-4 fill-current" />
                          ) : (
                            <Plus className="w-4 h-4" strokeWidth={2.5} />
                          )}
                        </button>
                      </div>
                      <div className="min-w-0 pt-2">
                        <div className="font-display text-[13px] font-bold truncate text-[var(--text-primary)]">
                          {continueBook
                            ? continueBook.displayName || continueBook.title
                            : isHe
                              ? 'ספרייה מוכנה'
                              : 'Atlas Ready'}
                        </div>
                        <div className="text-[11px] truncate text-[var(--text-muted)]">
                          {continueBook
                            ? copy.resumePage(continueBook.progressPage, continueBook.pageCount)
                            : isHe
                              ? `${activeBooks.length} מסמכים`
                              : `${activeBooks.length} documents`}
                        </div>
                      </div>
                    </LiquidSurface>
                  </div>

                  {/* Row 2: Wide Focus / Reader Mode Capsule + 2 Quick Reference Orbs */}
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <LiquidFocusPill
                        active={preferences.reduceMotion === false}
                        icon={<Sparkles className="w-4 h-4" strokeWidth={2.1} />}
                        title={
                          preferences.reduceMotion
                            ? isHe
                              ? 'תנועה מופחתת'
                              : 'Calm Motion'
                            : isHe
                              ? 'אנימציות חיות'
                              : 'Fluid Motion'
                        }
                        subtitle={
                          preferences.glassIntensity === 'clear'
                            ? isHe
                              ? 'זכוכית שקופה'
                              : 'Clear Glass'
                            : isHe
                              ? 'זכוכית חלבית'
                              : 'Frosted Glass'
                        }
                        onClick={() =>
                          updatePreferences({
                            glassIntensity:
                              preferences.glassIntensity === 'clear' ? 'frosted' : 'clear',
                          })
                        }
                      />
                    </div>
                    <LiquidOrb
                      label={isHe ? 'נוסחאות' : 'Formulas'}
                      onClick={() => {
                        const r = BUILTIN_REFERENCES[0];
                        if (r) onOpenBuiltinReference(r.catalogId, r.url, isHe ? r.titleHe : r.titleEn);
                      }}
                      className="h-[54px] w-[54px]"
                    >
                      <FunctionSquare className="w-5 h-5" strokeWidth={1.85} />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.tiktek}
                      onClick={() =>
                        setBuiltinRefModal({
                          url: TIKTEK_BASE_URL,
                          title: copy.tiktek,
                          isExternalWeb: true,
                        })
                      }
                      className="h-[54px] w-[54px]"
                    >
                      <ExternalLink className="w-[19px] h-[19px]" strokeWidth={1.85} />
                    </LiquidOrb>
                  </div>

                  {/* Row 3 & 4: Signature macOS Tahoe Display/Sound White-Filled Sliders */}
                  <LiquidSlider
                    label={isHe ? 'טשטוש רקע' : 'Display Blur'}
                    valueLabel={`${preferences.wallpaperBlur}px`}
                    value={preferences.wallpaperBlur}
                    min={0}
                    max={24}
                    startIcon={<Sparkles className="w-3.5 h-3.5" />}
                    endIcon={<Sun className="w-3.5 h-3.5" />}
                    onChange={(v) => updatePreferences({ wallpaperBlur: v })}
                  />

                  <LiquidSlider
                    label={isHe ? 'עוצמת עומק' : 'Backdrop Dim'}
                    valueLabel={`${preferences.wallpaperDim}%`}
                    value={preferences.wallpaperDim}
                    min={0}
                    max={75}
                    startIcon={<Contrast className="w-3.5 h-3.5" />}
                    endIcon={<Moon className="w-3.5 h-3.5" />}
                    onChange={(v) => updatePreferences({ wallpaperDim: v })}
                  />

                  {/* Row 5: Bottom 4 Clear Glass Utility Orbs (Ref exact composition!) */}
                  <div className="flex items-center justify-around pt-1">
                    <LiquidOrb
                      label={copy.languageLabel}
                      onClick={toggleLanguage}
                      className="h-[54px] w-[54px]"
                    >
                      <Languages className="w-5 h-5" strokeWidth={1.85} />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.calculator}
                      onClick={toggleCalculator}
                      active={calcActive}
                      className="h-[54px] w-[54px]"
                    >
                      <Calculator className="w-5 h-5" strokeWidth={1.85} />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.shortcutsTitle}
                      onClick={() => setShortcutsModalOpen(true)}
                      className="h-[54px] w-[54px]"
                    >
                      <Keyboard className="w-5 h-5" strokeWidth={1.85} />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.addDocument}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-[54px] w-[54px]"
                    >
                      <Plus className="w-5 h-5" strokeWidth={2.1} />
                    </LiquidOrb>
                  </div>

                  {/* Row 6: Tiny Centered "Edit Controls" Glass Capsule */}
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setRoute({ view: 'settings', tab: 'buttons' })}
                      className="lg-optical-pill h-8.5 px-5 rounded-full text-[12px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors"
                    >
                      {isHe ? 'עריכת כפתורים' : 'Edit Controls'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════════════════════════════════════════════════
          2. MODULAR EDITORIAL SPOTLIGHT & REFERENCES BENTO
         ══════════════════════════════════════════════════════════════ */}
      <div className={`mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 space-y-14 sm:space-y-18 pb-28 lg:pb-16 ${isFilteredView ? 'pt-24 sm:pt-28' : ''}`}>
        {!isFilteredView && (
          <CinemaReveal>
            <div className="lg-optical-panel rounded-[28px] p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[
                {
                  label: isHe ? 'מסמכים בספרייה' : 'Documents',
                  value: activeBooks.length,
                  hint: isHe ? 'PDF ו-Word' : 'PDF & DOCX',
                  onClick: () => {
                    setFilter({ kind: 'all' });
                    catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
                  },
                },
                {
                  label: isHe ? 'בקריאה פעילה' : 'In Progress',
                  value: inProgressCount,
                  hint: isHe ? 'מעקב עמוד אוטומטי' : 'Auto page sync',
                  onClick: () => {
                    setFilter({ kind: 'continue' });
                    catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
                  },
                },
                {
                  label: copy.favorites,
                  value: favCount,
                  hint: isHe ? 'גישה מהירה' : 'Pinned picks',
                  onClick: () => {
                    setFilter({ kind: 'favorites' });
                    catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
                  },
                },
                {
                  label: copy.shelves,
                  value: shelves.length,
                  hint: isHe ? 'לחץ ליצירת מדף' : 'Click to add shelf',
                  onClick: () => setNewShelfOpen(true),
                },
              ].map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={stat.onClick}
                  className="rounded-[20px] px-4 py-3.5 text-start bg-[var(--fill-quaternary)] hover:bg-[var(--fill-tertiary)] border border-[var(--separator)] transition-colors cursor-pointer"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-2xl sm:text-3xl font-bold tabular-nums text-[var(--text-primary)]">
                      {stat.value}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text-muted)] truncate">
                      {stat.hint}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-[var(--text-secondary)] mt-1 truncate">
                    {stat.label}
                  </p>
                </button>
              ))}
            </div>
          </CinemaReveal>
        )}

        {!isFilteredView && (
          <CinemaReveal className="space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="rs-section-kicker text-[var(--text-muted)]">
                  {isHe ? 'גישה מיידית' : 'FEATURED TOOLS'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] mt-1">
                  {copy.builtinReferencesSection}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {BUILTIN_REFERENCES.map((refItem, idx) => {
                const label = isHe ? refItem.titleHe : refItem.titleEn;
                const RefIcon = REF_ICONS[idx % REF_ICONS.length];
                return (
                  <button
                    key={refItem.catalogId}
                    type="button"
                    onClick={() => onOpenBuiltinReference(refItem.catalogId, refItem.url, label)}
                    className="group text-start cursor-pointer"
                  >
                    <LiquidSurface
                      variant="card"
                      interactive
                      className="p-5 h-full flex flex-col justify-between min-h-[168px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="w-11 h-11 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.3)] transition-transform group-hover:scale-110">
                          <RefIcon className="w-5 h-5" strokeWidth={2} />
                        </span>
                        <ForwardArrow className="w-4 h-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
                      </div>
                      <div className="pt-6">
                        <p className="text-[11px] font-mono-num uppercase tracking-wider text-[var(--text-muted)]">
                          {copy.pdfBadge}
                        </p>
                        <h3 className="font-display text-[18px] font-bold mt-1 text-[var(--text-primary)]">
                          {label}
                        </h3>
                      </div>
                    </LiquidSurface>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() =>
                  setBuiltinRefModal({
                    url: TIKTEK_BASE_URL,
                    title: copy.tiktek,
                    isExternalWeb: true,
                  })
                }
                className="group text-start cursor-pointer"
              >
                <LiquidSurface
                  variant="card"
                  interactive
                  className="p-5 h-full flex flex-col justify-between min-h-[168px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-11 h-11 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.3)] transition-transform group-hover:scale-110">
                      <ExternalLink className="w-5 h-5" strokeWidth={2} />
                    </span>
                    <ForwardArrow className="w-4 h-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="pt-6">
                    <p className="text-[11px] font-mono-num text-[var(--text-muted)]">tiktek.com</p>
                    <h3 className="font-display text-[18px] font-bold mt-1 text-[var(--text-primary)]">
                      {copy.tiktek}
                    </h3>
                  </div>
                </LiquidSurface>
              </button>

              <button
                type="button"
                onClick={() => openCalculator()}
                className="group text-start cursor-pointer"
              >
                <LiquidSurface
                  variant="card"
                  interactive
                  className="p-5 h-full flex flex-col justify-between min-h-[168px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="w-11 h-11 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.3)] transition-transform group-hover:scale-110">
                      <Calculator className="w-5 h-5" strokeWidth={2} />
                    </span>
                    <ForwardArrow className="w-4 h-4 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="pt-6">
                    <p className="text-[11px] font-mono-num text-[var(--text-muted)]">fx-991ES PLUS</p>
                    <h3 className="font-display text-[18px] font-bold mt-1 text-[var(--text-primary)]">
                      {copy.calculator}
                    </h3>
                  </div>
                </LiquidSurface>
              </button>
            </div>
          </CinemaReveal>
        )}

        {/* Continue Reading Spotlight Banner when user has books */}
        {!isFilteredView && continueBook && (() => {
          const pct = computeReadingPercent(continueBook.progressPage, continueBook.pageCount);
          const minsLeft = estimateReadingMinutes(continueBook.progressPage, continueBook.pageCount);
          return (
            <CinemaReveal>
              <LiquidSurface
                variant="panel"
                className="rounded-[32px] p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
              >
                <div className="flex items-center gap-5 min-w-0 flex-1">
                  <div className="w-16 h-22 sm:w-20 sm:h-28 rounded-[16px] overflow-hidden border border-white/30 shrink-0 shadow-lg">
                    <BookThumb
                      bookId={continueBook.id}
                      contentType={continueBook.contentType}
                      title={continueBook.displayName || continueBook.title}
                      compact
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="rs-section-kicker text-[var(--text-muted)]">
                      {copy.continueReading}
                    </p>
                    <h2 className="font-display text-xl sm:text-2xl font-bold truncate text-[var(--text-primary)]">
                      {continueBook.displayName || continueBook.title}
                    </h2>
                    <p className="text-xs sm:text-sm tabular-nums text-[var(--text-secondary)]">
                      {[
                        copy.resumePage(continueBook.progressPage, continueBook.pageCount),
                        continueBook.pageCount > 0 ? copy.minutesLeft(minsLeft) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <div className="flex items-center gap-3 max-w-sm pt-1">
                      <div className="flex-1 lg-slider-track h-3">
                        <div className="lg-slider-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[var(--text-primary)]">
                        {pct}%
                      </span>
                    </div>
                  </div>
                </div>
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  transition={LIQUID_SPRING}
                  type="button"
                  onClick={() => typeof continueBook.id === 'number' && openBookReader(continueBook.id)}
                  className="glass-tile-primary h-12 rounded-full px-7 inline-flex items-center justify-center gap-2 text-sm cursor-pointer shrink-0"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{copy.openBook}</span>
                </motion.button>
              </LiquidSurface>
            </CinemaReveal>
          );
        })()}

        {/* ══════════════════════════════════════════════════════════════
            3. YOUR LIBRARY CATALOG
           ══════════════════════════════════════════════════════════════ */}
        <section ref={catalogRef} className="space-y-6 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="rs-section-kicker text-[var(--text-muted)]">
                {copy.booksCount(filteredBooks.length)}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] mt-1">
                {sectionHeading}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filter.kind === 'trash' && trashedBooks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyTrashOpen(true)}
                  className="glass-tile rounded-full inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{copy.emptyTrashBtn}</span>
                </button>
              )}

              {!resolvedNewShelfBtn.hidden && (
                <button
                  type="button"
                  onClick={() => setNewShelfOpen(true)}
                  className="lg-optical-pill rounded-full inline-flex items-center gap-1.5 px-4 h-10 text-[13px] font-semibold cursor-pointer text-[var(--text-primary)] hover:bg-white/20 transition-colors"
                >
                  <ButtonIconGlyph icon={resolvedNewShelfBtn.icon} className="w-3.5 h-3.5" />
                  <span>
                    {isHe ? resolvedNewShelfBtn.labelHe : resolvedNewShelfBtn.labelEn}
                  </span>
                </button>
              )}

              {customToolbarButtons.map((btn) => (
                <CustomButtonView
                  key={btn.id}
                  label={isHe ? btn.labelHe : btn.labelEn}
                  icon={btn.icon}
                  bgColor={btn.bgColor}
                  textColor={btn.textColor}
                  borderColor={btn.borderColor}
                  size={btn.size}
                  shape={btn.shape}
                  shortcut={btn.shortcut}
                  onClick={() => executeSafeAction(btn.action)}
                />
              ))}
            </div>
          </div>

          {/* Quick Shelf Filter Pills */}
          {shelves.length > 0 && filter.kind !== 'trash' && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setFilter({ kind: 'all' })}
                className={`h-8.5 px-4 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                  filter.kind === 'all'
                    ? 'glass-tile-active'
                    : 'lg-optical-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {copy.allBooks}
              </button>
              {shelves.map((s) => {
                const active = filter.kind === 'shelf' && filter.shelf === s.name;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setFilter({ kind: 'shelf', shelf: s.name })}
                    className={`h-8.5 px-4 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-all ${
                      active
                        ? 'glass-tile-active'
                        : 'lg-optical-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Filter & Search Bar */}
          {(activeBooks.length > 0 || searchQuery.trim() || filter.kind === 'trash') && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
                <div className="relative flex-1 min-w-[180px] max-w-xs">
                  <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={copy.searchPlaceholder}
                    aria-label={copy.searchPlaceholder}
                    className="glass-input rounded-full w-full ps-10 pe-4 py-2 text-[13.5px] h-10"
                  />
                </div>

                {activeBooks.length > 0 && filter.kind !== 'trash' && (
                  <div className="glass-segmented rounded-full inline-flex items-center gap-0.5 text-xs">
                    {(
                      [
                        { id: 'all', label: copy.filterAll },
                        { id: 'reading', label: copy.filterReading },
                        { id: 'pdf', label: copy.filterPdf },
                        { id: 'docx', label: copy.filterDocx },
                      ] as const
                    ).map((item) => {
                      const active = typeFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTypeFilter(item.id)}
                          aria-pressed={active}
                          className={`relative px-3.5 h-8 rounded-full font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                            active
                              ? 'text-[var(--accent-primary)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="libraryTypeFilterActive"
                              transition={LIQUID_SPRING}
                              className="absolute inset-0 rounded-full bg-white shadow-sm"
                            />
                          )}
                          <span className="relative z-10">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="lg-optical-pill rounded-full inline-flex items-center gap-1.5 px-3.5 h-10">
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                  <select
                    value={preferences.sortBy}
                    onChange={(e) => updatePreferences({ sortBy: e.target.value as SortBy })}
                    aria-label="Sort"
                    className="bg-transparent text-xs font-semibold py-1 focus:outline-none cursor-pointer text-[var(--text-primary)]"
                  >
                    <option value="recent" className="text-slate-900">{copy.sortByRecent}</option>
                    <option value="added" className="text-slate-900">{copy.sortByAdded}</option>
                    <option value="title" className="text-slate-900">{copy.sortByTitle}</option>
                    <option value="progress" className="text-slate-900">{copy.sortByProgress}</option>
                  </select>
                </div>

                <div className="glass-segmented rounded-full inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => updatePreferences({ viewMode: 'grid' })}
                    aria-label={copy.gridView}
                    aria-pressed={preferences.viewMode === 'grid'}
                    className={`w-9 h-8 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                      preferences.viewMode === 'grid' ? 'lg-seg-active' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updatePreferences({ viewMode: 'list' })}
                    aria-label={copy.listView}
                    aria-pressed={preferences.viewMode === 'list'}
                    className={`w-9 h-8 flex items-center justify-center rounded-full transition-all cursor-pointer ${
                      preferences.viewMode === 'list' ? 'lg-seg-active' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Library Content */}
          {isLoadingLibrary ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {[1, 2, 3, 4, 5].map((idx) => (
                <div key={idx} className="glass-card aspect-[3/4] animate-pulse opacity-60" />
              ))}
            </div>
          ) : filteredBooks.length === 0 ? (
            <div className="py-6">
              <div className="lg-empty-state text-center flex flex-col items-center">
                <div className="w-14 h-14 rounded-full mb-5 bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.35)]">
                  <FilePlus2 className="w-6 h-6" strokeWidth={2} />
                </div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                  {filter.kind === 'trash'
                    ? copy.emptyTrashTitle
                    : activeBooks.length === 0
                      ? copy.emptyLibraryTitle
                      : copy.emptyFilterTitle}
                </h3>
                <p className="text-[14px] mt-2 max-w-sm leading-relaxed text-[var(--text-secondary)]">
                  {filter.kind === 'trash'
                    ? copy.emptyTrashDesc
                    : activeBooks.length === 0
                      ? copy.emptyLibraryDesc
                      : copy.emptyFilterDesc}
                </p>
                {filter.kind !== 'trash' && (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={isImporting}
                      onClick={() => fileInputRef.current?.click()}
                      className="glass-tile-primary rounded-full inline-flex items-center gap-2 px-6 h-11 text-sm cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{copy.addDocument}</span>
                    </button>
                    {(filter.kind !== 'all' || searchQuery || typeFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilter({ kind: 'all' });
                          setTypeFilter('all');
                          setSearchQuery('');
                        }}
                        className="lg-optical-pill rounded-full inline-flex items-center px-5 h-11 text-sm font-semibold cursor-pointer text-[var(--text-primary)]"
                      >
                        {copy.clearFilter}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : preferences.viewMode === 'list' ? (
            <div className="lg-grouped-list overflow-visible">
              {filteredBooks.map((book) => (
                <BookCard
                  key={book.id ?? book.contentHash}
                  book={book}
                  viewMode="list"
                  isTrashView={filter.kind === 'trash'}
                  onOpen={(b) => typeof b.id === 'number' && openBookReader(b.id)}
                  onRequestRename={(b) => {
                    setRenameTarget(b);
                    setRenameDraft(b.displayName || b.title);
                  }}
                  onRequestShelf={(b) => {
                    setShelfTarget(b);
                    setShelfDraft(b.shelf || '');
                  }}
                  onRequestTags={(b) => {
                    setTagsTarget(b);
                    setTagsDraft(b.tags.join(', '));
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
              {filteredBooks.map((book) => (
                <BookCard
                  key={book.id ?? book.contentHash}
                  book={book}
                  viewMode="grid"
                  isTrashView={filter.kind === 'trash'}
                  onOpen={(b) => typeof b.id === 'number' && openBookReader(b.id)}
                  onRequestRename={(b) => {
                    setRenameTarget(b);
                    setRenameDraft(b.displayName || b.title);
                  }}
                  onRequestShelf={(b) => {
                    setShelfTarget(b);
                    setShelfDraft(b.shelf || '');
                  }}
                  onRequestTags={(b) => {
                    setTagsTarget(b);
                    setTagsDraft(b.tags.join(', '));
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* ══════════════════════════════════════════════════════════════
            4. INTERACTIVE BACKDROP SHOWCASE STRIP (Uses Fast 640px Thumbs!)
           ══════════════════════════════════════════════════════════════ */}
        {!isFilteredView && (
          <CinemaReveal className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="rs-section-kicker text-[var(--text-muted)]">
                  {isHe ? 'רקעים חיים · תצוגה מקדימה מהירה' : 'LIVE BACKDROPS'}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] mt-1">
                  {isHe ? 'שנה את האווירה בלחיצה אחת' : 'Switch Atmosphere Instantly'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
                className="lg-optical-pill h-9 px-4 rounded-full text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 shrink-0"
              >
                {copy.viewAll}
              </button>
            </div>

            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
              {BUNDLED_WALLPAPERS.slice(0, 10).map((fileName) => {
                const path = `./wallpapers/${fileName}`;
                const active = preferences.wallpaperId === path;
                const isLightWp = fileName.includes('Light') || fileName.includes('Monochrome');
                return (
                  <button
                    key={fileName}
                    type="button"
                    onClick={() =>
                      updatePreferences({
                        wallpaperId: path,
                        wallpaperAssetId: undefined,
                        themeId: isLightWp ? 'liquid-frost' : 'obsidian-glass',
                        wallpaperDim: isLightWp ? 10 : 18,
                      })
                    }
                    className={`group relative w-44 sm:w-52 h-28 rounded-[22px] overflow-hidden shrink-0 cursor-pointer border-2 transition-all ${
                      active
                        ? 'border-white shadow-[0_0_24px_rgba(255,255,255,0.45)] scale-[1.02]'
                        : 'border-white/25 hover:border-white/70'
                    }`}
                  >
                    <img
                      src={encodeURI(getWallpaperThumbPath(path))}
                      alt={stripWallpaperExtension(fileName)}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                    <span className="absolute bottom-2.5 start-3 end-3 text-start text-[11.5px] font-semibold text-white truncate">
                      {stripWallpaperExtension(fileName)}
                    </span>
                  </button>
                );
              })}
            </div>
          </CinemaReveal>
        )}

        {/* ══════════════════════════════════════════════════════════════
            5. MINIMAL ROCKSTAR-STYLE CLEAN FOOTER
           ══════════════════════════════════════════════════════════════ */}
        <footer className="border-t border-[var(--separator)] pt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <div className="font-display font-bold tracking-[0.08em] uppercase text-[var(--text-primary)]">
            {copy.appName}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'appearance' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.settings}
            </button>
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'buttons' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isHe ? 'עורך כפתורים' : 'Button Editor'}
            </button>
            <button
              type="button"
              onClick={() => openCalculator()}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.calculator}
            </button>
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'storage' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isHe ? 'אחסון' : 'Storage'}
            </button>
            <button
              type="button"
              onClick={() => setRoute({ view: 'settings', tab: 'backup' })}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isHe ? 'גיבוי' : 'Backup'}
            </button>
            <button
              type="button"
              onClick={() => setShortcutsModalOpen(true)}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {copy.shortcutsTitle}
            </button>
          </div>
        </footer>
      </div>

      {/* Confirm Empty Trash Modal */}
      <ModalDialog
        open={confirmEmptyTrashOpen}
        title={copy.emptyTrashBtn}
        onClose={() => setConfirmEmptyTrashOpen(false)}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
            {copy.emptyTrashConfirm}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEmptyTrashOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmEmptyTrashOpen(false);
                void emptyTrash();
              }}
              className="rounded-full px-5 h-10 text-sm font-semibold bg-red-600 text-white cursor-pointer hover:brightness-110 transition"
            >
              {copy.confirm}
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Rename Modal */}
      <ModalDialog
        open={Boolean(renameTarget)}
        title={copy.rename}
        onClose={() => setRenameTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (renameTarget && typeof renameTarget.id === 'number') {
              void renameBook(renameTarget.id, renameDraft);
            }
            setRenameTarget(null);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={renameDraft}
            onChange={(e) => setRenameDraft(e.target.value)}
            maxLength={160}
            required
            autoFocus
            className="glass-input w-full px-4 py-2.5 text-sm min-h-[44px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="glass-tile-primary rounded-full px-5 h-10 text-sm cursor-pointer"
            >
              {copy.save}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Assign Shelf Modal */}
      <ModalDialog
        open={Boolean(shelfTarget)}
        title={copy.assignShelf}
        onClose={() => setShelfTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (shelfTarget && typeof shelfTarget.id === 'number') {
              void assignShelf(shelfTarget.id, shelfDraft);
            }
            setShelfTarget(null);
          }}
          className="space-y-4"
        >
          {shelves.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {shelves.map((s) => {
                const active = shelfDraft === s.name;
                return (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setShelfDraft(s.name)}
                    className={`glass-tile rounded-full px-3.5 h-8 text-xs font-semibold cursor-pointer ${
                      active ? 'glass-tile-active' : ''
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          )}
          <input
            type="text"
            value={shelfDraft}
            onChange={(e) => setShelfDraft(e.target.value)}
            placeholder={copy.shelfNamePrompt}
            maxLength={60}
            className="glass-input w-full px-4 py-2.5 text-sm min-h-[44px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShelfTarget(null)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="glass-tile-primary rounded-full px-5 h-10 text-sm cursor-pointer"
            >
              {copy.save}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Edit Tags Modal */}
      <ModalDialog
        open={Boolean(tagsTarget)}
        title={copy.editTags}
        onClose={() => setTagsTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (tagsTarget && typeof tagsTarget.id === 'number') {
              const parsed = tagsDraft
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean);
              void updateTags(tagsTarget.id, parsed);
            }
            setTagsTarget(null);
          }}
          className="space-y-4"
        >
          <p className="text-xs text-[var(--text-secondary)]">{copy.tagsCommaHint}</p>
          <input
            type="text"
            value={tagsDraft}
            onChange={(e) => setTagsDraft(e.target.value)}
            maxLength={160}
            autoFocus
            className="glass-input w-full px-4 py-2.5 text-sm min-h-[44px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTagsTarget(null)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="glass-tile-primary rounded-full px-5 h-10 text-sm cursor-pointer"
            >
              {copy.save}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* New Shelf Modal */}
      <ModalDialog
        open={newShelfOpen}
        title={copy.newShelf}
        onClose={() => setNewShelfOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void createShelf(newShelfName);
            setNewShelfName('');
            setNewShelfOpen(false);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            value={newShelfName}
            onChange={(e) => setNewShelfName(e.target.value)}
            placeholder={copy.shelfNamePrompt}
            maxLength={60}
            required
            autoFocus
            className="glass-input w-full px-4 py-2.5 text-sm min-h-[44px]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewShelfOpen(false)}
              className="glass-tile rounded-full px-4 h-10 text-sm font-medium cursor-pointer"
            >
              {copy.cancel}
            </button>
            <button
              type="submit"
              className="glass-tile-primary rounded-full px-5 h-10 text-sm cursor-pointer"
            >
              {copy.save}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
