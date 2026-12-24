import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  Calculator,
  Clock,
  Contrast,
  Keyboard,
  Languages,
  Layers,
  Menu,
  Moon,
  Palette,
  Play,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import { BUILTIN_BUTTON_CATALOG, resolveBuiltinButton } from '../../data/buttonCatalog';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CURATED_ACCENTS } from '../../services/glassTheme';
import { getWallpaperThumbPath } from '../../services/wallpaperUtils';
import { CINEMA_EASE, LIQUID_SPRING, LiquidFocusPill, LiquidOrb, LiquidSlider } from '../glass/LiquidGlass';
import { ButtonIconGlyph } from '../common/CustomButtonRenderer';

interface TopBarProps {
  onOpenDrawer: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenDrawer }) => {
  const {
    copy,
    preferences,
    toggleLanguage,
    allThemes,
    activeTheme,
    updatePreferences,
    importFiles,
    isImporting,
    setCommandPaletteOpen,
    setShortcutsModalOpen,
    route,
    setRoute,
    filter,
    setFilter,
    books,
    openBookReader,
    calculatorWindow,
    toggleCalculator,
  } = useWorkspace();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const ccRef = useRef<HTMLDivElement>(null);
  const [ccOpen, setCcOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!ccOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (ccRef.current && !ccRef.current.contains(e.target as Node)) {
        setCcOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCcOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [ccOpen]);

  const resolvedImport = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_import')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const resolvedCalc = useMemo(() => {
    const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'lib_calc')!;
    return resolveBuiltinButton(spec, preferences.buttonOverrides);
  }, [preferences.buttonOverrides]);

  const recentBook = useMemo(
    () =>
      books
        .filter((b) => b.deletedAt === null)
        .sort((a, b) => (b.lastOpenedAtMs || b.addedAtMs) - (a.lastOpenedAtMs || a.addedAtMs))[0],
    [books]
  );

  const calcActive = calculatorWindow.open && !calculatorWindow.minimized;
  const isHe = preferences.language === 'he';

  const navItems = [
    {
      id: 'all',
      label: isHe ? 'ספרייה' : 'Library',
      active: route.view === 'library' && filter.kind === 'all',
      onClick: () => {
        setFilter({ kind: 'all' });
        setRoute({ view: 'library' });
      },
      Icon: BookOpen,
    },
    {
      id: 'favorites',
      label: copy.favorites,
      active: route.view === 'library' && filter.kind === 'favorites',
      onClick: () => {
        setFilter({ kind: 'favorites' });
        setRoute({ view: 'library' });
      },
      Icon: Star,
    },
    {
      id: 'recent',
      label: isHe ? 'אחרונים' : 'Recent',
      active: route.view === 'library' && filter.kind === 'continue',
      onClick: () => {
        setFilter({ kind: 'continue' });
        setRoute({ view: 'library' });
      },
      Icon: Clock,
    },
    {
      id: 'settings',
      label: copy.settings,
      active: route.view === 'settings',
      onClick: () => setRoute({ view: 'settings', tab: 'appearance' }),
      Icon: Settings,
    },
  ];

  const cycleGlassTheme = () => {
    const idx = allThemes.findIndex((t) => t.id === activeTheme.id);
    const next = allThemes[(idx + 1) % allThemes.length];
    if (next) {
      updatePreferences({
        themeId: next.id,
        wallpaperId: next.recommendedWallpaper || preferences.wallpaperId,
      });
    }
  };

  const toggleDarkLight = () => {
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

  return (
    <header
      className={`fixed top-0 inset-x-0 z-30 safe-pt transition-all duration-300 ${
        scrolled ? 'py-2.5' : 'py-3.5 sm:py-4'
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2.5">
        {/* Start Cluster: Drawer Orb + Rockstar Wordmark */}
        <div className="flex items-center gap-2.5 min-w-0">
          <LiquidOrb
            label={isHe ? 'תפריט מדפים' : 'Open shelves drawer'}
            onClick={onOpenDrawer}
            size="md"
            className="h-10 w-10"
          >
            <Menu className="w-[18px] h-[18px]" strokeWidth={1.9} />
          </LiquidOrb>

          <button
            type="button"
            onClick={() => {
              setFilter({ kind: 'all' });
              setRoute({ view: 'library' });
            }}
            className="lg-optical-pill h-10 rounded-full px-3.5 flex items-center gap-2.5 cursor-pointer shrink-0 transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#040814] shadow-[0_0_14px_rgba(255,255,255,0.4)]">
              <Layers className="w-3.5 h-3.5" strokeWidth={2.4} />
            </span>
            <span className="font-display text-[15px] font-bold tracking-[0.08em] uppercase text-[var(--text-primary)] whitespace-nowrap">
              {isHe ? copy.appName : 'ATLAS'}
            </span>
          </button>
        </div>

        {/* Center Floating Glass Nav Capsule (Desktop) */}
        <nav
          aria-label="Primary"
          className="hidden lg:flex items-center lg-optical-pill rounded-full p-1 gap-0.5"
        >
          {navItems.map(({ id, label, active, onClick }) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`relative h-8.5 px-4 rounded-full text-[13px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                active
                  ? 'text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="topNavActivePill"
                  transition={LIQUID_SPRING}
                  className="absolute inset-0 rounded-full bg-white/95 shadow-[0_4px_16px_rgba(0,0,0,0.22),0_0_18px_rgba(255,255,255,0.3)]"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          ))}
        </nav>

        {/* End Utility Glass Cluster */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Search Capsule */}
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label={copy.commandShortcut}
            className="lg-optical-pill h-10 rounded-full px-3 sm:px-4 flex items-center gap-2.5 text-[13px] font-medium cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Search className="w-[15px] h-[15px] shrink-0" strokeWidth={2} />
            <span className="hidden xl:inline">{copy.commandShortcut}</span>
            <kbd
              dir="ltr"
              className="hidden xl:inline-block font-mono-num text-[10.5px] opacity-70 ps-1"
            >
              ⌘K
            </kbd>
          </button>

          {/* Scientific Calculator Orb */}
          {!resolvedCalc.hidden && (
            <LiquidOrb
              label={isHe ? resolvedCalc.labelHe : resolvedCalc.labelEn}
              active={calcActive}
              onClick={toggleCalculator}
              className="hidden sm:inline-flex h-10 w-10"
            >
              <Calculator className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </LiquidOrb>
          )}

          {/* Apple Liquid Glass Control Center Popover Trigger */}
          <div ref={ccRef} className="relative">
            <LiquidOrb
              label={isHe ? 'מרכז בקרה' : 'Control Center'}
              active={ccOpen}
              onClick={() => setCcOpen((v) => !v)}
              className="h-10 w-10"
            >
              <SlidersHorizontal className="w-[17px] h-[17px]" strokeWidth={1.9} />
            </LiquidOrb>

            <AnimatePresence>
              {ccOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.95 }}
                  transition={{ duration: 0.22, ease: CINEMA_EASE }}
                  className="fixed sm:absolute inset-x-3 sm:inset-x-auto sm:end-0 top-[68px] sm:top-full mt-0 sm:mt-3 z-50 sm:w-[356px] max-h-[82dvh] overflow-y-auto no-scrollbar space-y-3 p-4 rounded-[32px] lg-popover"
                >
                  {/* Top Row: Focus Capsule + 2 Active White Orbs | Mini Media Tile */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="flex flex-col gap-2.5">
                      <LiquidFocusPill
                        active={true}
                        icon={<Palette className="w-4 h-4" strokeWidth={2.1} />}
                        title={isHe ? activeTheme.nameHe : activeTheme.nameEn}
                        subtitle={isHe ? 'ערכת נושא' : 'Glass Theme'}
                        onClick={cycleGlassTheme}
                      />
                      <div className="flex items-center justify-between gap-2 px-1">
                        <LiquidOrb
                          active={!activeTheme.tokens.isDark}
                          label={isHe ? 'החלפת בהיר/כהה' : 'Toggle Light/Dark'}
                          onClick={toggleDarkLight}
                          size="lg"
                          className="flex-1 h-12 rounded-full"
                        >
                          {activeTheme.tokens.isDark ? (
                            <Moon className="w-[19px] h-[19px]" strokeWidth={2} />
                          ) : (
                            <Sun className="w-[19px] h-[19px]" strokeWidth={2} />
                          )}
                        </LiquidOrb>
                        <LiquidOrb
                          active={calcActive}
                          label={copy.calculator}
                          onClick={() => {
                            toggleCalculator();
                            setCcOpen(false);
                          }}
                          size="lg"
                          className="flex-1 h-12 rounded-full"
                        >
                          <Calculator className="w-[19px] h-[19px]" strokeWidth={2} />
                        </LiquidOrb>
                      </div>
                    </div>

                    {/* Mini Now Reading Media Card (Tahoe Control Center style) */}
                    <div className="rounded-[26px] border border-white/25 bg-white/10 p-3 flex flex-col justify-between min-h-[112px]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-10 h-10 rounded-[12px] overflow-hidden bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] border border-white/30 flex items-center justify-center shrink-0">
                          {preferences.wallpaperId &&
                          preferences.wallpaperId.startsWith('./wallpapers/') ? (
                            <img
                              src={encodeURI(getWallpaperThumbPath(preferences.wallpaperId))}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <BookOpen className="w-4 h-4 text-white" />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (recentBook?.id != null) {
                              openBookReader(recentBook.id);
                              setCcOpen(false);
                            } else {
                              fileInputRef.current?.click();
                              setCcOpen(false);
                            }
                          }}
                          aria-label={recentBook ? copy.continueReading : copy.addDocument}
                          className="w-8 h-8 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center cursor-pointer shadow-[0_0_16px_rgba(255,255,255,0.35)] hover:scale-105 transition-transform"
                        >
                          {recentBook ? (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <div className="min-w-0 pt-2">
                        <p className="text-[12.5px] font-bold truncate text-[var(--text-primary)]">
                          {recentBook
                            ? recentBook.displayName || recentBook.title
                            : isHe
                              ? 'מוכן לקריאה'
                              : 'Ready to Read'}
                        </p>
                        <p className="text-[10.5px] truncate text-[var(--text-muted)]">
                          {recentBook
                            ? `${recentBook.progressPage}/${recentBook.pageCount || 1}`
                            : isHe
                              ? 'ייבא PDF או Word'
                              : 'Import PDF or DOCX'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Signature White-Filled Liquid Glass Sliders */}
                  <LiquidSlider
                    compact
                    label={isHe ? 'טשטוש רקע' : 'Backdrop Blur'}
                    valueLabel={`${preferences.wallpaperBlur}px`}
                    value={preferences.wallpaperBlur}
                    min={0}
                    max={24}
                    startIcon={<Sparkles className="w-3.5 h-3.5" />}
                    onChange={(v) => updatePreferences({ wallpaperBlur: v })}
                  />

                  <LiquidSlider
                    compact
                    label={isHe ? 'עוצמת הצללה' : 'Cinema Dim'}
                    valueLabel={`${preferences.wallpaperDim}%`}
                    value={preferences.wallpaperDim}
                    min={0}
                    max={75}
                    startIcon={<Contrast className="w-3.5 h-3.5" />}
                    onChange={(v) => updatePreferences({ wallpaperDim: v })}
                  />

                  {/* Accent Orbs */}
                  <div className="flex items-center justify-between gap-1.5 px-1.5">
                    {CURATED_ACCENTS.slice(0, 7).map((sw) => {
                      const active = (preferences.accentOverride || '') === sw.hex;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          title={isHe ? sw.labelHe : sw.labelEn}
                          aria-label={isHe ? sw.labelHe : sw.labelEn}
                          onClick={() => updatePreferences({ accentOverride: sw.hex })}
                          className="w-7 h-7 rounded-full cursor-pointer transition-transform hover:scale-110 border border-white/40"
                          style={{
                            background: sw.hex || activeTheme.tokens.accentPrimary,
                            boxShadow: active
                              ? '0 0 0 2px rgba(255,255,255,0.95), 0 0 18px rgba(255,255,255,0.45)'
                              : undefined,
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Bottom Utility Orb Row (matches reference image) */}
                  <div className="flex items-center justify-around pt-1">
                    <LiquidOrb
                      label={copy.languageLabel}
                      onClick={toggleLanguage}
                      size="md"
                    >
                      <Languages className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.shortcutsTitle}
                      onClick={() => {
                        setShortcutsModalOpen(true);
                        setCcOpen(false);
                      }}
                      size="md"
                    >
                      <Keyboard className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.glassStudioTitle}
                      onClick={() => {
                        setRoute({ view: 'settings', tab: 'appearance' });
                        setCcOpen(false);
                      }}
                      size="md"
                    >
                      <Palette className="w-4 h-4" />
                    </LiquidOrb>
                    <LiquidOrb
                      label={copy.addDocument}
                      onClick={() => {
                        fileInputRef.current?.click();
                        setCcOpen(false);
                      }}
                      size="md"
                    >
                      <Plus className="w-4 h-4" />
                    </LiquidOrb>
                  </div>

                  {/* Centered Edit Controls Pill */}
                  <div className="flex justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setRoute({ view: 'settings', tab: 'buttons' });
                        setCcOpen(false);
                      }}
                      className="lg-optical-pill h-8 px-4 rounded-full text-[11.5px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-white/20 transition-colors"
                    >
                      {isHe ? 'עריכת כפתורים' : 'Edit Controls'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Language Toggle Pill */}
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={copy.languageLabel}
            className="hidden sm:inline-flex lg-optical-pill h-10 rounded-full px-3 items-center gap-1.5 text-[12.5px] font-semibold cursor-pointer text-[var(--text-primary)] hover:bg-white/20 transition-colors"
          >
            <Languages className="w-4 h-4" strokeWidth={1.85} />
            <span>{isHe ? 'EN' : 'עב'}</span>
          </button>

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

          {/* Primary Luminous White Pill CTA */}
          {!resolvedImport.hidden && (
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              transition={LIQUID_SPRING}
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="glass-tile-primary h-10 rounded-full px-3.5 sm:px-4.5 inline-flex items-center justify-center gap-1.5 text-[13px] cursor-pointer whitespace-nowrap shrink-0"
              aria-label={isHe ? resolvedImport.labelHe : resolvedImport.labelEn}
              title={isHe ? resolvedImport.labelHe : resolvedImport.labelEn}
            >
              <ButtonIconGlyph icon={resolvedImport.icon} className="w-4 h-4" />
              <span className="hidden sm:inline">
                {isHe ? resolvedImport.labelHe : resolvedImport.labelEn}
              </span>
            </motion.button>
          )}
        </div>
      </div>
    </header>
  );
};
