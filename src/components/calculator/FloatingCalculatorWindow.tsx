import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Calculator, GripHorizontal, Maximize2, Minimize2, Minus, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { CINEMA_EASE } from '../glass/LiquidGlass';
import { CasioCalculator } from './CasioCalculator';

type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const MIN_WIDTH = 340;
const MIN_HEIGHT = 470;
const HEADER_HEIGHT = 38;

export const FloatingCalculatorWindow: React.FC = () => {
  const {
    calculatorWindow,
    updateCalculatorWindow,
    closeCalculator,
    copy,
  } = useWorkspace();

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  const [interactionState, setInteractionState] = useState<
    | {
        kind: 'drag';
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
      }
    | {
        kind: 'resize';
        edge: ResizeEdge;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
        origW: number;
        origH: number;
      }
    | null
  >(null);

  const windowBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isMobileSheet = viewport.width < 680;

  useEffect(() => {
    if (calculatorWindow.open && !calculatorWindow.minimized && !isMobileSheet) {
      const id = window.requestAnimationFrame(() => {
        const captureEl = windowBoxRef.current?.querySelector<HTMLElement>('[data-casio-capture="true"]');
        (captureEl ?? windowBoxRef.current)?.focus({ preventScroll: true });
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [calculatorWindow.open, calculatorWindow.minimized, isMobileSheet]);

  // Constrain coordinates inside viewport whenever viewport shrinks or opens
  const clampedBounds = (() => {
    const maxW = Math.max(MIN_WIDTH, viewport.width - 16);
    const maxH = Math.max(MIN_HEIGHT, viewport.height - 16);
    const w = Math.min(Math.max(MIN_WIDTH, calculatorWindow.width), maxW);
    const h = Math.min(Math.max(MIN_HEIGHT, calculatorWindow.height), maxH);
    const x = Math.min(Math.max(8, calculatorWindow.x), Math.max(8, viewport.width - w - 8));
    const y = Math.min(Math.max(8, calculatorWindow.y), Math.max(8, viewport.height - HEADER_HEIGHT - 8));
    return { x, y, width: w, height: h };
  })();

  useEffect(() => {
    if (!interactionState) return;

    const onPointerMove = (e: PointerEvent) => {
      const dx = e.clientX - interactionState.startClientX;
      const dy = e.clientY - interactionState.startClientY;

      if (interactionState.kind === 'drag') {
        const w = clampedBounds.width;
        const nextX = Math.min(
          Math.max(8, interactionState.origX + dx),
          Math.max(8, viewport.width - w - 8)
        );
        const nextY = Math.min(
          Math.max(8, interactionState.origY + dy),
          Math.max(8, viewport.height - HEADER_HEIGHT - 12)
        );
        updateCalculatorWindow({ x: Math.round(nextX), y: Math.round(nextY) });
        return;
      }

      const { edge, origX, origY, origW, origH } = interactionState;
      let nextX = origX;
      let nextY = origY;
      let nextW = origW;
      let nextH = origH;

      if (edge.includes('e')) {
        nextW = Math.min(viewport.width - origX - 8, Math.max(MIN_WIDTH, origW + dx));
      }
      if (edge.includes('s')) {
        nextH = Math.min(viewport.height - origY - 8, Math.max(MIN_HEIGHT, origH + dy));
      }
      if (edge.includes('w')) {
        const maxShift = origW - MIN_WIDTH;
        const shift = Math.max(-origX + 8, Math.min(maxShift, dx));
        nextX = origX + shift;
        nextW = origW - shift;
      }
      if (edge.includes('n')) {
        const maxShift = origH - MIN_HEIGHT;
        const shift = Math.max(-origY + 8, Math.min(maxShift, dy));
        nextY = origY + shift;
        nextH = origH - shift;
      }

      updateCalculatorWindow({
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
      });
    };

    const onPointerUp = () => setInteractionState(null);

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [interactionState, clampedBounds.width, viewport.width, viewport.height, updateCalculatorWindow]);

  if (!calculatorWindow.open) return null;

  // Minimized floating bar (always leaves workspace unobstructed behind it)
  if (calculatorWindow.minimized) {
    return (
      <div
        className="fixed bottom-4 end-4 z-[46] pointer-events-none daf-anim-pop safe-pb"
        dir="ltr"
      >
        <div
          className="lg-optical-panel rounded-full pointer-events-auto flex items-center gap-2 px-4 py-2"
          style={{ color: 'var(--text-primary)' }}
        >
          <button
            type="button"
            onClick={() => updateCalculatorWindow({ minimized: false })}
            className="flex items-center gap-2 text-xs font-bold cursor-pointer min-h-[34px] px-1"
          >
            <Calculator className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="whitespace-nowrap">{copy.calculatorModel}</span>
          </button>
          <button
            type="button"
            onClick={() => updateCalculatorWindow({ minimized: false })}
            aria-label={copy.calcRestore}
            className="glass-tile min-w-[30px] min-h-[30px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={closeCalculator}
            aria-label={copy.close}
            className="glass-tile min-w-[30px] min-h-[30px] flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // Responsive slide-over bottom sheet on mobile viewports (< 680px)
  if (isMobileSheet) {
    return (
      <div className="fixed inset-x-0 bottom-0 z-[46] pointer-events-none flex justify-center px-2 pb-2 safe-pb">
        <motion.section
          initial={{ opacity: 0, y: 28, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: CINEMA_EASE }}
          role="dialog"
          aria-label={copy.calculatorModel}
          className="lg-optical-panel rounded-[32px] pointer-events-auto w-full max-w-md max-h-[84dvh] flex flex-col overflow-hidden"
          style={{ color: 'var(--text-primary)' }}
        >
          <div
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b shrink-0"
            style={{ borderColor: 'color-mix(in srgb, var(--border-hairline) 60%, transparent)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Calculator className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span className="text-xs font-bold truncate">{copy.calculatorModel}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => updateCalculatorWindow({ minimized: true })}
                aria-label={copy.calcMinimize}
                className="glass-tile min-w-[34px] min-h-[34px] flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeCalculator}
                aria-label={copy.close}
                className="glass-tile min-w-[34px] min-h-[34px] flex items-center justify-center cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-2 flex justify-center">
            <div className="w-full max-w-[376px]">
              <CasioCalculator compact />
            </div>
          </div>
        </motion.section>
      </div>
    );
  }

  const isMax = calculatorWindow.maximized;
  const boxStyle: React.CSSProperties = isMax
    ? {
        left: '16px',
        top: '16px',
        width: `${Math.max(360, viewport.width - 32)}px`,
        height: `${Math.max(480, viewport.height - 32)}px`,
      }
    : {
        left: `${clampedBounds.x}px`,
        top: `${clampedBounds.y}px`,
        width: `${clampedBounds.width}px`,
        height: `${clampedBounds.height}px`,
      };

  const startResize = (edge: ResizeEdge) => (e: React.PointerEvent) => {
    if (isMax) return;
    e.preventDefault();
    e.stopPropagation();
    setInteractionState({
      kind: 'resize',
      edge,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: clampedBounds.x,
      origY: clampedBounds.y,
      origW: clampedBounds.width,
      origH: clampedBounds.height,
    });
  };

  return (
    <div className="fixed inset-0 z-[46] pointer-events-none" dir="ltr">
      <motion.section
        ref={windowBoxRef}
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: CINEMA_EASE }}
        role="dialog"
        aria-label={copy.calculatorModel}
        tabIndex={-1}
        className="lg-optical-panel rounded-[30px] pointer-events-auto fixed flex flex-col overflow-hidden focus:outline-none"
        style={{
          ...boxStyle,
          color: 'var(--text-primary)',
          transition: interactionState ? 'none' : 'width 180ms ease, height 180ms ease',
        }}
      >
        {/* Draggable Window Title Bar */}
        <div
          onPointerDown={(e) => {
            if (isMax) return;
            if ((e.target as HTMLElement).closest('button')) return;
            e.preventDefault();
            setInteractionState({
              kind: 'drag',
              startClientX: e.clientX,
              startClientY: e.clientY,
              origX: clampedBounds.x,
              origY: clampedBounds.y,
            });
          }}
          onDoubleClick={() => updateCalculatorWindow({ maximized: !isMax })}
          className="h-10.5 px-3.5 border-b flex items-center justify-between gap-2 select-none shrink-0"
          style={{
            borderColor: 'color-mix(in srgb, var(--border-hairline) 60%, transparent)',
            cursor: isMax ? 'default' : interactionState?.kind === 'drag' ? 'grabbing' : 'grab',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-3.5 h-3.5 shrink-0 opacity-60" />
            <Calculator className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-xs font-bold truncate">{copy.calculatorModel}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updateCalculatorWindow({ minimized: true })}
              title={copy.calcMinimize}
              aria-label={copy.calcMinimize}
              className="glass-tile w-7 h-7 flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateCalculatorWindow({ maximized: !isMax })}
              title={isMax ? copy.calcRestore : copy.calcMaximize}
              aria-label={isMax ? copy.calcRestore : copy.calcMaximize}
              className="glass-tile w-7 h-7 flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isMax ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={closeCalculator}
              title={copy.close}
              aria-label={copy.close}
              className="glass-tile w-7 h-7 flex items-center justify-center hover:text-red-500 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Calculator Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-2 flex justify-center">
          <div className={isMax ? 'w-full max-w-[440px] my-auto' : 'w-full'}>
            <CasioCalculator compact={clampedBounds.width < 365} />
          </div>
        </div>

        {/* 8-Edge & Corner Resize Handles */}
        {!isMax && (
          <>
            <div onPointerDown={startResize('n')} className="absolute top-0 inset-x-2 h-1.5 cursor-ns-resize z-20" />
            <div onPointerDown={startResize('s')} className="absolute bottom-0 inset-x-2 h-1.5 cursor-ns-resize z-20" />
            <div onPointerDown={startResize('e')} className="absolute inset-y-2 right-0 w-1.5 cursor-ew-resize z-20" />
            <div onPointerDown={startResize('w')} className="absolute inset-y-2 left-0 w-1.5 cursor-ew-resize z-20" />
            <div onPointerDown={startResize('nw')} className="absolute top-0 left-0 w-3 h-3 cursor-nwse-resize z-30" />
            <div onPointerDown={startResize('ne')} className="absolute top-0 right-0 w-3 h-3 cursor-nesw-resize z-30" />
            <div onPointerDown={startResize('sw')} className="absolute bottom-0 left-0 w-3 h-3 cursor-nesw-resize z-30" />
            <div onPointerDown={startResize('se')} className="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize z-30" />
          </>
        )}
      </motion.section>
    </div>
  );
};
