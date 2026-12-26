import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface SplashScreenProps {
  enabled: boolean;
  durationMs: number;
  reduceMotion?: boolean;
}

/**
 * Opening Atlas splash screen shown briefly on initial load, then smoothly fading away.
 * Bypassed automatically when disabled in Settings or when `?autostart=1` is present.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({
  enabled,
  durationMs,
  reduceMotion = false,
}) => {
  const [visible, setVisible] = useState<boolean>(() => {
    if (!enabled) return false;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
    }
    return true;
  });

  useEffect(() => {
    if (!visible) return;
    const clamped = Math.max(400, Math.min(4000, Number.isFinite(durationMs) ? durationMs : 1000));
    const timer = window.setTimeout(() => setVisible(false), clamped);
    return () => window.clearTimeout(timer);
  }, [visible, durationMs]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="atlas-splash"
          data-testid="atlas-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: reduceMotion ? 1 : 1.02 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.45, ease: [0.22, 1, 0.36, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-[120] flex flex-col items-center justify-center px-6 select-none cursor-pointer"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(28, 54, 110, 0.45), rgba(4, 8, 20, 0.96) 72%)',
            backdropFilter: 'blur(26px)',
            WebkitBackdropFilter: 'blur(26px)',
          }}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="text-center"
          >
            <h1 className="font-display text-6xl sm:text-8xl font-bold tracking-[0.14em] text-white drop-shadow-[0_12px_40px_rgba(59,130,246,0.35)]">
              ATLAS
            </h1>
            <p className="mt-4 text-base sm:text-xl font-medium tracking-wide text-white/80">
              A brand new library experience
            </p>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.65 }}
            transition={{ delay: reduceMotion ? 0 : 0.2, duration: 0.35 }}
            className="absolute bottom-8 inset-x-0 text-center text-xs font-medium tracking-[0.18em] uppercase text-white/70"
          >
            now in beta!
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
