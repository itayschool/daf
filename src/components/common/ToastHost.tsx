import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CINEMA_EASE } from '../glass/LiquidGlass';

export const ToastHost: React.FC = () => {
  const { toasts, dismissToast, copy } = useWorkspace();

  return (
    <div
      className="fixed bottom-24 lg:bottom-5 end-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100%-2rem)] pointer-events-none safe-pb"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const Icon =
            toast.tone === 'success'
              ? CheckCircle2
              : toast.tone === 'error' || toast.tone === 'warning'
              ? AlertCircle
              : Info;

          const iconColor =
            toast.tone === 'success'
              ? '#22C55E'
              : toast.tone === 'error'
              ? '#EF4444'
              : toast.tone === 'warning'
              ? '#F59E0B'
              : 'var(--accent-primary)';

          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.95 }}
              transition={{ duration: 0.22, ease: CINEMA_EASE }}
              className="lg-popover rounded-[22px] pointer-events-auto flex items-center gap-3 px-4 py-3 text-sm font-medium"
              style={{ color: 'var(--text-primary)' }}
            >
              <Icon className="w-4 h-4 shrink-0" style={{ color: iconColor }} />
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={copy.close}
                className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/15 transition-colors text-[var(--text-muted)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
