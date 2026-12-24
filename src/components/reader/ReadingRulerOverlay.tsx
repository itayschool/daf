import React, { useEffect, useState } from 'react';

interface ReadingRulerOverlayProps {
  enabled: boolean;
  bandHeight: number;
  containerRef: React.RefObject<HTMLElement | null>;
}

/**
 * Non-blocking horizontal reading ruler / focus band overlay (inspired by Readwise Reader & modern accessibility tools).
 * Uses pointer-events: none so clicking, highlighting, and scrolling underneath remain completely uninterrupted.
 */
export const ReadingRulerOverlay: React.FC<ReadingRulerOverlayProps> = ({
  enabled,
  bandHeight,
  containerRef,
}) => {
  const [centerY, setCenterY] = useState<number>(280);

  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    const initRect = container.getBoundingClientRect();
    if (initRect.height > 0) {
      setCenterY(Math.round(initRect.height * 0.36));
    }

    const updateFromClientY = (clientY: number) => {
      const rect = container.getBoundingClientRect();
      const localY = Math.max(0, Math.min(rect.height, clientY - rect.top));
      setCenterY(localY);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen' || e.pointerType === 'touch') {
        updateFromClientY(e.clientY);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, [enabled, containerRef]);

  if (!enabled) return null;

  const half = Math.max(20, Math.round(bandHeight / 2));
  const topHeight = Math.max(0, centerY - half);
  const bottomTop = Math.max(0, centerY + half);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      {/* Top dim mask */}
      <div
        className="absolute inset-x-0 top-0"
        style={{
          height: `${topHeight}px`,
          backgroundColor: 'rgba(15, 23, 42, 0.24)',
        }}
      />
      {/* Bottom dim mask */}
      <div
        className="absolute inset-x-0 bottom-0"
        style={{
          top: `${bottomTop}px`,
          backgroundColor: 'rgba(15, 23, 42, 0.24)',
        }}
      />
      {/* Subtle bottom hairline guide */}
      <div
        className="absolute inset-x-0"
        style={{
          top: `${topHeight}px`,
          height: `${half * 2}px`,
          borderTop: '1px solid color-mix(in srgb, var(--accent-primary) 45%, transparent)',
          borderBottom: '1.5px solid color-mix(in srgb, var(--accent-primary) 72%, transparent)',
        }}
      />
    </div>
  );
};
