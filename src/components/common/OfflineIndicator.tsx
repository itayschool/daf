import React from 'react';
import { WifiOff } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useOnlineStatus } from '../../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const { copy } = useWorkspace();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="glass-bar flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold border-x-0 border-t-0"
      style={{ color: 'var(--text-secondary)' }}
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
      <span>{copy.offlineBanner}</span>
    </div>
  );
};
