import React, { useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'framer-motion';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { useContainerLayout } from './hooks/useContainerLayout';
import { computeWallpaperVeilGradient } from './services/glassTheme';
import { CINEMA_EASE } from './components/glass/LiquidGlass';
import { FloatingCalculatorWindow } from './components/calculator/FloatingCalculatorWindow';
import { CommandPalette } from './components/common/CommandPalette';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { ShortcutsModal } from './components/common/ShortcutsModal';
import { ToastHost } from './components/common/ToastHost';
import { NavigationRail } from './components/layout/NavigationRail';
import { TopBar } from './components/layout/TopBar';
import { LibraryView } from './components/library/LibraryView';
import { BuiltinPdfViewer } from './components/reader/BuiltinPdfViewer';
import { ReaderWorkspace } from './components/reader/ReaderWorkspace';
import { SettingsView } from './components/settings/SettingsView';

const AppShell: React.FC = () => {
  const {
    route,
    activeTheme,
    preferences,
    resolvedWallpaperUrl,
    shortcutsModalOpen,
    setShortcutsModalOpen,
    builtinRefModal,
    setBuiltinRefModal,
  } = useWorkspace();
  const shellRef = useRef<HTMLDivElement>(null);
  const layout = useContainerLayout(shellRef);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { scrollY } = useScroll();
  const parallaxY = useTransform(scrollY, [0, 1200], [0, 110]);
  const parallaxScale = useTransform(scrollY, [0, 900], [1.05, 1.14]);

  const veilGradient = computeWallpaperVeilGradient(
    preferences.wallpaperDim,
    activeTheme.tokens.isDark
  );

  const isReader = route.view === 'reader';

  return (
    <div
      ref={shellRef}
      className={`relative w-full ${
        isReader ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      } flex flex-col transition-colors duration-500 ${
        resolvedWallpaperUrl ? 'has-wallpaper' : ''
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Full-Bleed Cinema Parallax Wallpaper Layer (crossfades smoothly on swap) */}
      <div
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        aria-hidden="true"
      >
        <AnimatePresence mode="sync">
          {resolvedWallpaperUrl && (
            <motion.div
              key={resolvedWallpaperUrl}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.75, ease: CINEMA_EASE }}
              style={{
                y: isReader || preferences.reduceMotion ? 0 : parallaxY,
                scale: isReader || preferences.reduceMotion ? 1.05 : parallaxScale,
              }}
              className="absolute -inset-8"
            >
              <div
                className={`w-full h-full bg-cover bg-center ${
                  !isReader && !preferences.reduceMotion ? 'cinema-bg-drift' : ''
                }`}
                style={{
                  backgroundImage: `url("${encodeURI(resolvedWallpaperUrl)}")`,
                  filter:
                    preferences.wallpaperBlur > 0
                      ? `blur(${preferences.wallpaperBlur}px)`
                      : undefined,
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Atmospheric cinema veil + subtle vignette so clear glass & bold type read effortlessly */}
        <div
          className="absolute inset-0 transition-all duration-300"
          style={{
            background: resolvedWallpaperUrl
              ? veilGradient
              : `radial-gradient(circle at 18% 12%, var(--mesh-a), transparent 46%),
                 radial-gradient(circle at 82% 24%, var(--mesh-b), transparent 42%),
                 var(--bg-canvas)`,
          }}
        />
        {activeTheme.tokens.isDark && resolvedWallpaperUrl && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(4,8,20,0.22) 0%, rgba(4,8,20,0.06) 36%, rgba(4,8,20,0.46) 100%)',
            }}
          />
        )}
        <div className="absolute inset-0 rs-cinema-grain" />
      </div>

      {/* Main Content Layer */}
      <div className="relative z-10 flex-1 flex flex-col min-h-0">
        <OfflineIndicator />

        {isReader ? (
          <ReaderWorkspace bookId={route.bookId} />
        ) : (
          <>
            <TopBar onOpenDrawer={() => setDrawerOpen(true)} />

            <NavigationRail
              isNarrow={layout.isNarrowViewport}
              drawerOpen={drawerOpen}
              onCloseDrawer={() => setDrawerOpen(false)}
            />

            <main className="relative z-0 flex-1 flex flex-col">
              <AnimatePresence mode="wait">
                {route.view === 'library' && (
                  <motion.div
                    key="view-library"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.28, ease: CINEMA_EASE }}
                    className="flex-1 flex flex-col"
                  >
                    <LibraryView
                      onOpenBuiltinReference={(_catalogId, url, title) =>
                        setBuiltinRefModal({ url, title })
                      }
                    />
                  </motion.div>
                )}

                {route.view === 'settings' && (
                  <motion.div
                    key="view-settings"
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.34, ease: CINEMA_EASE }}
                    className="flex-1 flex flex-col pt-20 sm:pt-24 pb-28 lg:pb-14"
                  >
                    <SettingsView
                      initialTab={route.tab}
                      onOpenShortcuts={() => setShortcutsModalOpen(true)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </>
        )}
      </div>

      {builtinRefModal && (
        <BuiltinPdfViewer
          url={builtinRefModal.url}
          title={builtinRefModal.title}
          isExternalWeb={builtinRefModal.isExternalWeb}
          onClose={() => setBuiltinRefModal(null)}
        />
      )}

      {/* Independent Persistent Floating Scientific Calculator */}
      <FloatingCalculatorWindow />

      <CommandPalette />
      <ShortcutsModal
        open={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />
      <ToastHost />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <WorkspaceProvider>
      <AppShell />
    </WorkspaceProvider>
  );
};

export default App;
