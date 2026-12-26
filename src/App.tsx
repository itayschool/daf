import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { useContainerLayout } from './hooks/useContainerLayout';
import { CINEMA_EASE } from './components/glass/LiquidGlass';
import { FloatingCalculatorWindow } from './components/calculator/FloatingCalculatorWindow';
import { CommandPalette } from './components/common/CommandPalette';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { ShortcutsModal } from './components/common/ShortcutsModal';
import { SplashScreen } from './components/common/SplashScreen';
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

  const isReader = route.view === 'reader';

  return (
    <div
      ref={shellRef}
      className={`relative w-full ${
        isReader ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      } flex flex-col transition-colors duration-300 ${
        resolvedWallpaperUrl ? 'has-wallpaper' : ''
      }`}
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Crisp single-layer wallpaper (blur & dim now affect buttons/controls instead of background) */}
      <div
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
        aria-hidden="true"
      >
        {resolvedWallpaperUrl ? (
          <img
            key={resolvedWallpaperUrl}
            src={encodeURI(resolvedWallpaperUrl)}
            alt=""
            decoding="async"
            draggable={false}
            className="w-full h-full object-cover object-center transition-opacity duration-300"
          />
        ) : (
          <div
            className="w-full h-full"
            style={{
              background: `radial-gradient(circle at 18% 12%, var(--mesh-a), transparent 46%),
                 radial-gradient(circle at 82% 24%, var(--mesh-b), transparent 42%),
                 var(--bg-canvas)`,
            }}
          />
        )}

        {activeTheme.tokens.isDark && resolvedWallpaperUrl && (
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(4,8,20,0.18) 0%, rgba(4,8,20,0.04) 40%, rgba(4,8,20,0.34) 100%)',
            }}
          />
        )}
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
                    transition={{ duration: 0.24, ease: CINEMA_EASE }}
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
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.28, ease: CINEMA_EASE }}
                    className="flex-1 flex flex-col pt-24 sm:pt-28 pb-28 lg:pb-14"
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
      <SplashScreen
        enabled={preferences.splashEnabled}
        durationMs={preferences.splashDurationMs}
        reduceMotion={preferences.reduceMotion}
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
