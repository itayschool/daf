import { useEffect, useState, type RefObject } from 'react';

export interface ContainerLayoutMetrics {
  width: number;
  height: number;
  isCompactRail: boolean;
  isNarrowViewport: boolean;
  canSplitView: boolean;
  isShortLandscape: boolean;
}

export function useContainerLayout(ref: RefObject<HTMLElement | null>): ContainerLayoutMetrics {
  const [metrics, setMetrics] = useState<ContainerLayoutMetrics>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    return computeMetrics(w, h);
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = (w: number, h: number) => {
      setMetrics((prev) => {
        const next = computeMetrics(w, h);
        if (
          prev.width === next.width &&
          prev.height === next.height &&
          prev.isCompactRail === next.isCompactRail &&
          prev.isNarrowViewport === next.isNarrowViewport &&
          prev.canSplitView === next.canSplitView &&
          prev.isShortLandscape === next.isShortLandscape
        ) {
          return prev;
        }
        return next;
      });
    };

    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      update(Math.round(rect.width), Math.round(rect.height));
    }

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width);
        const h = Math.round(entry.contentRect.height);
        if (w > 0 && h > 0) {
          update(w, h);
        }
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return metrics;
}

function computeMetrics(width: number, height: number): ContainerLayoutMetrics {
  // Container-width driven layout thresholds rather than rigid device assumptions:
  // - Split-view requires enough width for both primary reader (>= 420px) and secondary pane (>= 360px) plus divider/padding
  const canSplitView = width >= 840;
  const isCompactRail = width < 1080;
  const isNarrowViewport = width < 680;
  const isShortLandscape = height < 520 && width > height;

  return {
    width,
    height,
    isCompactRail,
    isNarrowViewport,
    canSplitView,
    isShortLandscape,
  };
}
