import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { copy } = useWorkspace();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (!isInstallable && !isIOS) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`glass-tile inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] ${
          compact ? 'w-full justify-start' : ''
        }`}
        aria-label={copy.installApp}
      >
        <Download className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
        <span>{copy.installApp}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4 daf-anim-fade"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="lg-popover rounded-[28px] w-full max-w-sm p-5 daf-anim-pop"
            style={{ color: 'var(--text-primary)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="glass-icon-well w-9 h-9 flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <h3 id="ios-install-title" className="text-base font-bold">
                  {copy.iosInstallTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="glass-tile min-w-[36px] min-h-[36px] flex items-center justify-center cursor-pointer"
                aria-label={copy.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p
              className="text-sm leading-relaxed whitespace-pre-line mb-5"
              style={{ color: 'var(--text-secondary)' }}
            >
              {copy.iosInstallSteps}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="glass-tile-primary w-full py-2.5 text-sm font-semibold min-h-[44px] cursor-pointer"
            >
              {copy.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
