import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { formatTimerSeconds } from '../../services/readerUtils';

type TimerMode = 'pomodoro' | 'stopwatch';
type PomodoroPhase = 'focus' | 'break';

const FOCUS_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

export const StudyTimerPopover: React.FC = () => {
  const { copy, pushToast } = useWorkspace();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [running, setRunning] = useState(false);
  const [remainingSec, setRemainingSec] = useState(FOCUS_SECONDS);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      if (mode === 'stopwatch') {
        setElapsedSec((prev) => prev + 1);
      } else {
        setRemainingSec((prev) => {
          if (prev <= 1) {
            setRunning(false);
            if (phase === 'focus') {
              pushToast(copy.timerDoneNotice, 'success');
              setPhase('break');
              return BREAK_SECONDS;
            }
            setPhase('focus');
            return FOCUS_SECONDS;
          }
          return prev - 1;
        });
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running, mode, phase, copy.timerDoneNotice, pushToast]);

  const handleModeChange = (next: TimerMode) => {
    setRunning(false);
    setMode(next);
  };

  const handleReset = () => {
    setRunning(false);
    if (mode === 'stopwatch') {
      setElapsedSec(0);
    } else {
      setRemainingSec(phase === 'focus' ? FOCUS_SECONDS : BREAK_SECONDS);
    }
  };

  const displaySeconds = mode === 'stopwatch' ? elapsedSec : remainingSec;
  const showActiveTime = running || (mode === 'stopwatch' && elapsedSec > 0) || (mode === 'pomodoro' && remainingSec !== FOCUS_SECONDS);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={copy.studyTimer}
        aria-expanded={open}
        title={copy.studyTimer}
        className={`glass-tile hidden sm:inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] px-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
          running || open ? 'glass-tile-active' : ''
        }`}
        style={!(running || open) ? { color: 'var(--text-secondary)' } : undefined}
      >
        <Timer className="w-4 h-4 shrink-0" />
        {showActiveTime && (
          <span className="font-mono-num text-[11px] tabular-nums">
            {formatTimerSeconds(displaySeconds)}
          </span>
        )}
      </button>

      {open && (
        <div
          className="lg-popover rounded-[24px] absolute end-0 top-full mt-2 z-40 w-68 p-4 space-y-3 daf-anim-pop"
          style={{ color: 'var(--text-primary)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">{copy.studyTimer}</span>
            {mode === 'pomodoro' && (
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {phase === 'focus' ? copy.timerFocusLabel : copy.timerBreakLabel}
              </span>
            )}
          </div>

          <div className="glass-segmented grid grid-cols-2 gap-0.5 text-xs">
            <button
              type="button"
              onClick={() => handleModeChange('pomodoro')}
              className={`folio-radius-inner py-1.5 font-semibold cursor-pointer transition-all ${
                mode === 'pomodoro' ? 'glass-tile-active border' : ''
              }`}
              style={mode !== 'pomodoro' ? { color: 'var(--text-muted)' } : undefined}
            >
              {copy.timerPomodoro}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('stopwatch')}
              className={`folio-radius-inner py-1.5 font-semibold cursor-pointer transition-all ${
                mode === 'stopwatch' ? 'glass-tile-active border' : ''
              }`}
              style={mode !== 'stopwatch' ? { color: 'var(--text-muted)' } : undefined}
            >
              {copy.timerStopwatch}
            </button>
          </div>

          <div
            dir="ltr"
            className="text-center font-mono-num text-3xl font-semibold tracking-tight py-1 tabular-nums"
          >
            {formatTimerSeconds(displaySeconds)}
          </div>

          {mode === 'pomodoro' && (
            <div className="flex items-center justify-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setPhase('focus');
                  setRemainingSec(FOCUS_SECONDS);
                }}
                className="px-2.5 py-1 rounded-md border cursor-pointer"
                style={{
                  borderColor: phase === 'focus' ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  color: phase === 'focus' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                25m
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setPhase('break');
                  setRemainingSec(BREAK_SECONDS);
                }}
                className="px-2.5 py-1 rounded-md border cursor-pointer"
                style={{
                  borderColor: phase === 'break' ? 'var(--accent-primary)' : 'var(--border-hairline)',
                  color: phase === 'break' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                5m
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="glass-tile-primary flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold cursor-pointer"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? copy.timerPause : copy.timerStart}</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              aria-label={copy.timerReset}
              title={copy.timerReset}
              className="glass-tile inline-flex items-center justify-center min-w-[36px] min-h-[36px] cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
