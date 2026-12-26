import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { History, Palette, RotateCcw, Trash2 } from 'lucide-react';
import {
  CALCULATOR_COLOR_PRESETS,
  DEFAULT_CALCULATOR_COLOR,
  computeCalculatorPalette,
} from '../../services/glassTheme';
import {
  type CasioContextState,
  type CasioMode,
  type ComplexValue,
  type EqnSubMode,
  type NumberBase,
  type StatRow,
  type StatSubMode,
  type TableRow,
  type VariableName,
  computeStatistics,
  createInitialCasioContext,
  evaluateBaseNExpression,
  evaluateCompOrCmplx,
  evaluateMatrixExpression,
  evaluateVectorExpression,
  formatBaseValue,
  formatCasioNumber,
  formatComplexCasio,
  formatDms,
  formatEngineering,
  generateFunctionTable,
  isComplexValue,
  parseBaseLiteral,
  solveCubic,
  solveEquationForX,
  solveLinear2x2,
  solveLinear3x3,
  solveQuadratic,
  standardNormalCdf,
  toFractionRepresentation,
} from '../../services/casio/casioEngine';
import {
  METRIC_CONVERSIONS,
  SCIENTIFIC_CONSTANTS,
} from '../../services/casio/constantsAndConversions';
import { useWorkspace } from '../../context/WorkspaceContext';

type OverlayScreen =
  | 'none'
  | 'mode'
  | 'setup'
  | 'const'
  | 'conv'
  | 'clr'
  | 'drg'
  | 'sto'
  | 'rcl'
  | 'solve'
  | 'calc-vars'
  | 'stat-type'
  | 'stat-data'
  | 'stat-menu'
  | 'matrix-edit'
  | 'matrix-menu'
  | 'vector-edit'
  | 'vector-menu'
  | 'base-logic'
  | 'color'
  | 'history';

interface HistoryEntry {
  id: string;
  mode: CasioMode;
  expr: string;
  result: string;
}

const STAT_MODES: Array<{ id: StatSubMode; label: string }> = [
  { id: '1-VAR', label: '1: 1-VAR' },
  { id: 'A+BX', label: '2: A+BX (Linear)' },
  { id: '_+CX2', label: '3: _+CX² (Quad)' },
  { id: 'lnX', label: '4: ln X (Log)' },
  { id: 'e^X', label: '5: e^X (Exp)' },
  { id: 'A·B^X', label: '6: A·B^X (Pow)' },
  { id: 'A·X^B', label: '7: A·X^B' },
  { id: '1/X', label: '8: 1/X (Inv)' },
];

const VAR_NAMES: VariableName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

const CASIO_STORAGE_KEY = 'daf_casio_state_v1';

export const CasioCalculator: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { preferences, updatePreferences, calcLaunchCommand, clearCalcLaunchCommand } = useWorkspace();
  const calcPalette = useMemo(
    () => computeCalculatorPalette(preferences.calculatorColor),
    [preferences.calculatorColor]
  );
  const rootRef = useRef<HTMLDivElement>(null);

  const [ctx, setCtx] = useState<CasioContextState>(() => {
    try {
      const raw = localStorage.getItem(CASIO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CasioContextState>;
        return { ...createInitialCasioContext(), ...parsed };
      }
    } catch {
      // Ignore storage error
    }
    return createInitialCasioContext();
  });

  const [expression, setExpression] = useState('');
  const [cursorPos, setCursorPos] = useState(0);
  const [displayResult, setDisplayResult] = useState('0');
  const [rawNumericResult, setRawNumericResult] = useState<number | ComplexValue | null>(0);
  const [fractionMode, setFractionMode] = useState(false);
  const [dmsMode, setDmsMode] = useState(false);
  const [engShift, setEngShift] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [shiftActive, setShiftActive] = useState(false);
  const [alphaActive, setAlphaActive] = useState(false);
  const [hypActive, setHypActive] = useState(false);
  const [overlay, setOverlay] = useState<OverlayScreen>('none');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  // Interactive Mode State
  const [constQuery, setConstQuery] = useState('');
  const [solveGuess, setSolveGuess] = useState('0');
  const [calcVarsDraft, setCalcVarsDraft] = useState<Record<string, string>>({});

  // STAT State
  const [statRowsDraft, setStatRowsDraft] = useState<StatRow[]>([
    { x: 1, y: 2, freq: 1 },
    { x: 2, y: 4, freq: 1 },
    { x: 3, y: 6, freq: 1 },
  ]);
  const [normalT, setNormalT] = useState('0');

  // EQN State
  const [eqnMode, setEqnMode] = useState<EqnSubMode>('quad');
  const [eqnCoeffs, setEqnCoeffs] = useState<number[]>([1, -5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const [eqnOutput, setEqnOutput] = useState<string[]>([]);

  // MATRIX & VECTOR Edit State
  const [editingMatrix, setEditingMatrix] = useState<'MatA' | 'MatB' | 'MatC'>('MatA');
  const [editingVector, setEditingVector] = useState<'VctA' | 'VctB' | 'VctC'>('VctA');

  // TABLE State
  const [tableFx, setTableFx] = useState('X^2');
  const [tableGx, setTableGx] = useState('');
  const [tableStart, setTableStart] = useState('1');
  const [tableEnd, setTableEnd] = useState('5');
  const [tableStep, setTableStep] = useState('1');
  const [tableRows, setTableRows] = useState<TableRow[]>([]);
  const [tableError, setTableError] = useState('');

  // Persist Casio context state cleanly across navigation & reload
  useEffect(() => {
    try {
      localStorage.setItem(CASIO_STORAGE_KEY, JSON.stringify(ctx));
    } catch {
      // Ignore quota errors
    }
  }, [ctx]);

  // Honor external mode/expression launch requests (e.g., from Custom Buttons)
  useEffect(() => {
    if (!calcLaunchCommand) return;
    if (calcLaunchCommand.mode) {
      setCtx((prev) => ({ ...prev, mode: calcLaunchCommand.mode! }));
      setOverlay('none');
      setErrorMsg(null);
    }
    if (calcLaunchCommand.expression) {
      setExpression(calcLaunchCommand.expression);
      setCursorPos(calcLaunchCommand.expression.length);
    }
    clearCalcLaunchCommand();
  }, [calcLaunchCommand, clearCalcLaunchCommand]);

  const insertToken = useCallback(
    (tok: string) => {
      setErrorMsg(null);
      setFractionMode(false);
      setDmsMode(false);
      setEngShift(null);
      setExpression((prev) => {
        const pos = Math.min(cursorPos, prev.length);
        const next = prev.slice(0, pos) + tok + prev.slice(pos);
        setCursorPos(pos + tok.length);
        return next;
      });
    },
    [cursorPos]
  );

  const backspace = useCallback(() => {
    setErrorMsg(null);
    setExpression((prev) => {
      const pos = Math.min(cursorPos, prev.length);
      if (pos === 0) return prev;
      setCursorPos(pos - 1);
      return prev.slice(0, pos - 1) + prev.slice(pos);
    });
  }, [cursorPos]);

  const clearAll = useCallback(() => {
    setExpression('');
    setCursorPos(0);
    setDisplayResult('0');
    setErrorMsg(null);
    setFractionMode(false);
    setDmsMode(false);
    setEngShift(null);
    setShiftActive(false);
    setAlphaActive(false);
    setHypActive(false);
    setOverlay('none');
  }, []);

  const pushHistory = useCallback((mode: CasioMode, expr: string, result: string) => {
    setHistory((prev) => [
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, mode, expr, result },
      ...prev.slice(0, 39),
    ]);
    setHistoryIdx(-1);
  }, []);

  const formatMatrixDisplay = useCallback(
    (m: number[][]): string => {
      return m
        .map((row) => `[ ${row.map((v) => formatCasioNumber(v, ctx.setup)).join('  ')} ]`)
        .join('\n');
    },
    [ctx.setup]
  );

  const formatVectorDisplay = useCallback(
    (v: number[]): string => `[ ${v.map((n) => formatCasioNumber(n, ctx.setup)).join(' , ')} ]`,
    [ctx.setup]
  );

  const evaluateCurrentExpression = useCallback(
    (overrideExpr?: string) => {
      const targetExpr = (overrideExpr ?? expression).trim();
      if (!targetExpr) return;
      setErrorMsg(null);
      setFractionMode(false);
      setDmsMode(false);
      setEngShift(null);

      try {
        if (ctx.mode === 'BASE-N') {
          const val32 = evaluateBaseNExpression(targetExpr, ctx.base);
          const formatted = formatBaseValue(val32, ctx.base);
          setDisplayResult(formatted);
          setRawNumericResult(val32);
          setCtx((prev) => ({ ...prev, preAns: prev.ans, ans: val32 }));
          pushHistory('BASE-N', `${ctx.base}: ${targetExpr}`, formatted);
          return;
        }

        if (ctx.mode === 'MATRIX') {
          const res = evaluateMatrixExpression(targetExpr, ctx.matrices);
          if (typeof res === 'number') {
            const f = formatCasioNumber(res, ctx.setup);
            setDisplayResult(f);
            setRawNumericResult(res);
            setCtx((prev) => ({ ...prev, preAns: prev.ans, ans: res }));
            pushHistory('MATRIX', targetExpr, f);
          } else {
            const f = formatMatrixDisplay(res);
            setDisplayResult(f);
            setRawNumericResult(null);
            setCtx((prev) => ({
              ...prev,
              matrices: { ...prev.matrices, MatAns: res },
            }));
            pushHistory('MATRIX', targetExpr, f.replace(/\n/g, ' '));
          }
          return;
        }

        if (ctx.mode === 'VECTOR') {
          const res = evaluateVectorExpression(targetExpr, ctx.vectors);
          if (typeof res === 'number') {
            const f = formatCasioNumber(res, ctx.setup);
            setDisplayResult(f);
            setRawNumericResult(res);
            setCtx((prev) => ({ ...prev, preAns: prev.ans, ans: res }));
            pushHistory('VECTOR', targetExpr, f);
          } else {
            const f = formatVectorDisplay(res);
            setDisplayResult(f);
            setRawNumericResult(null);
            setCtx((prev) => ({
              ...prev,
              vectors: { ...prev.vectors, VctAns: res },
            }));
            pushHistory('VECTOR', targetExpr, f);
          }
          return;
        }

        // COMP or CMPLX
        const res = evaluateCompOrCmplx(targetExpr, ctx);
        if (typeof res === 'string') {
          setDisplayResult(res);
          setRawNumericResult(null);
          pushHistory(ctx.mode, targetExpr, res);
          return;
        }

        if (isComplexValue(res)) {
          const formatted = formatComplexCasio(res, ctx.setup);
          setDisplayResult(formatted);
          setRawNumericResult(res);
          setCtx((prev) => ({ ...prev, preAns: prev.ans, ans: res }));
          pushHistory('CMPLX', targetExpr, formatted);
          return;
        }

        // Real number: in MthIO, show fraction/surd/pi naturally if exact match exists
        const decimalStr = formatCasioNumber(res, ctx.setup);
        let shown = decimalStr;
        if (ctx.setup.displayFormat === 'MthIO' && !Number.isInteger(res)) {
          const exact = toFractionRepresentation(res, ctx.setup.fractionStyle);
          if (exact && exact.length <= 16) {
            shown = exact;
            setFractionMode(true);
          }
        }
        setDisplayResult(shown);
        setRawNumericResult(res);
        setCtx((prev) => ({ ...prev, preAns: prev.ans, ans: res }));
        pushHistory(ctx.mode, targetExpr, shown);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Syntax ERROR';
        setErrorMsg(msg);
      }
    },
    [ctx, expression, formatMatrixDisplay, formatVectorDisplay, pushHistory]
  );

  // Toggle S<=>D display
  const toggleSD = useCallback(() => {
    if (typeof rawNumericResult !== 'number') return;
    setDmsMode(false);
    setEngShift(null);
    if (!fractionMode) {
      const frac = toFractionRepresentation(rawNumericResult, ctx.setup.fractionStyle);
      if (frac) {
        setDisplayResult(frac);
        setFractionMode(true);
        return;
      }
    }
    setDisplayResult(formatCasioNumber(rawNumericResult, ctx.setup));
    setFractionMode(false);
  }, [ctx.setup, fractionMode, rawNumericResult]);

  // Toggle DMS °′″ display
  const handleDmsToggle = useCallback(() => {
    if (typeof rawNumericResult !== 'number') {
      insertToken('°');
      return;
    }
    if (!dmsMode) {
      setDisplayResult(formatDms(rawNumericResult));
      setDmsMode(true);
    } else {
      setDisplayResult(formatCasioNumber(rawNumericResult, ctx.setup));
      setDmsMode(false);
    }
  }, [ctx.setup, dmsMode, insertToken, rawNumericResult]);

  // ENG / <-ENG
  const handleEngStep = useCallback(
    (delta: number) => {
      if (typeof rawNumericResult !== 'number') return;
      const nextOffset = (engShift ?? 0) + delta;
      setEngShift(nextOffset);
      setDisplayResult(formatEngineering(rawNumericResult, nextOffset));
    },
    [engShift, rawNumericResult]
  );

  // Store / Recall Variable
  const handleVariableSlot = useCallback(
    (vName: VariableName, op: 'sto' | 'rcl' | 'insert') => {
      if (op === 'sto') {
        setCtx((prev) => ({
          ...prev,
          variables: { ...prev.variables, [vName]: prev.ans },
        }));
        setDisplayResult(
          isComplexValue(ctx.ans)
            ? formatComplexCasio(ctx.ans, ctx.setup)
            : formatCasioNumber(ctx.ans, ctx.setup)
        );
        setOverlay('none');
      } else if (op === 'rcl') {
        const val = ctx.variables[vName];
        setDisplayResult(
          isComplexValue(val)
            ? formatComplexCasio(val, ctx.setup)
            : formatCasioNumber(val, ctx.setup)
        );
        setRawNumericResult(val);
        setOverlay('none');
      } else {
        insertToken(vName);
      }
    },
    [ctx.ans, ctx.setup, ctx.variables, insertToken]
  );

  // Physical keyboard support inside calculator
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!el.contains(target)) return;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        evaluateCurrentExpression();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Delete' || e.key === 'Escape') {
        e.preventDefault();
        clearAll();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursorPos((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursorPos((p) => Math.min(expression.length, p + 1));
      } else if (e.key === 'ArrowUp' && history.length > 0) {
        e.preventDefault();
        const nextIdx = Math.min(history.length - 1, historyIdx + 1);
        setHistoryIdx(nextIdx);
        setExpression(history[nextIdx].expr.replace(/^(DEC|HEX|BIN|OCT): /, ''));
        setDisplayResult(history[nextIdx].result);
      } else if (e.key === 'ArrowDown' && historyIdx > 0) {
        e.preventDefault();
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setExpression(history[nextIdx].expr.replace(/^(DEC|HEX|BIN|OCT): /, ''));
        setDisplayResult(history[nextIdx].result);
      } else if (/^[0-9+\-*/().,^%A-Fa-f]$/.test(e.key)) {
        e.preventDefault();
        if (e.key === '*') insertToken('×');
        else if (e.key === '/') insertToken('÷');
        else insertToken(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    backspace,
    clearAll,
    evaluateCurrentExpression,
    expression.length,
    history,
    historyIdx,
    insertToken,
  ]);

  // Sublabel helper: consumes SHIFT / ALPHA cleanly
  const pressFunctionKey = (actions: {
    normal?: () => void;
    shift?: () => void;
    alpha?: () => void;
    hyp?: () => void;
    baseN?: () => void;
  }) => {
    if (ctx.mode === 'BASE-N' && !shiftActive && !alphaActive && actions.baseN) {
      actions.baseN();
      return;
    }
    if (shiftActive && actions.shift) {
      setShiftActive(false);
      actions.shift();
      return;
    }
    if (alphaActive && actions.alpha) {
      setAlphaActive(false);
      actions.alpha();
      return;
    }
    if (hypActive && actions.hyp) {
      setHypActive(false);
      actions.hyp();
      return;
    }
    setShiftActive(false);
    setAlphaActive(false);
    actions.normal?.();
  };

  // Solve EQN Handler
  const handleSolveEqn = () => {
    try {
      if (eqnMode === '2x2') {
        const res = solveLinear2x2(
          eqnCoeffs[0],
          eqnCoeffs[1],
          eqnCoeffs[2],
          eqnCoeffs[3],
          eqnCoeffs[4],
          eqnCoeffs[5]
        );
        setEqnOutput([
          `X = ${formatCasioNumber(res.x, ctx.setup)}`,
          `Y = ${formatCasioNumber(res.y, ctx.setup)}`,
        ]);
      } else if (eqnMode === '3x3') {
        const res = solveLinear3x3([
          [eqnCoeffs[0], eqnCoeffs[1], eqnCoeffs[2], eqnCoeffs[3]],
          [eqnCoeffs[4], eqnCoeffs[5], eqnCoeffs[6], eqnCoeffs[7]],
          [eqnCoeffs[8], eqnCoeffs[9], eqnCoeffs[10], eqnCoeffs[11]],
        ]);
        setEqnOutput([
          `X = ${formatCasioNumber(res.x, ctx.setup)}`,
          `Y = ${formatCasioNumber(res.y, ctx.setup)}`,
          `Z = ${formatCasioNumber(res.z, ctx.setup)}`,
        ]);
      } else if (eqnMode === 'quad') {
        const q = solveQuadratic(eqnCoeffs[0], eqnCoeffs[1], eqnCoeffs[2]);
        const f = (v: number | ComplexValue) =>
          isComplexValue(v)
            ? formatComplexCasio(v, ctx.setup)
            : formatCasioNumber(v, ctx.setup);
        setEqnOutput([
          `X₁ = ${f(q.x1)}`,
          `X₂ = ${f(q.x2)}`,
          `${q.extremum}: (${formatCasioNumber(q.vertexX, ctx.setup)}, ${formatCasioNumber(q.vertexY, ctx.setup)})`,
        ]);
      } else {
        const roots = solveCubic(eqnCoeffs[0], eqnCoeffs[1], eqnCoeffs[2], eqnCoeffs[3]);
        const f = (v: number | ComplexValue) =>
          isComplexValue(v)
            ? formatComplexCasio(v, ctx.setup)
            : formatCasioNumber(v, ctx.setup);
        setEqnOutput([`X₁ = ${f(roots[0])}`, `X₂ = ${f(roots[1])}`, `X₃ = ${f(roots[2])}`]);
      }
    } catch (err) {
      setEqnOutput([err instanceof Error ? err.message : 'Math ERROR']);
    }
  };

  // Compute STAT summary live when inside stat-menu
  const statSummary = useMemo(() => {
    try {
      return computeStatistics(statRowsDraft, ctx.statMode);
    } catch (err) {
      return err instanceof Error ? err.message : 'Data Empty';
    }
  }, [statRowsDraft, ctx.statMode]);

  // BASE-N live cross-base preview
  const baseValue32 = useMemo(() => {
    if (ctx.mode !== 'BASE-N') return 0;
    if (typeof rawNumericResult === 'number') return rawNumericResult | 0;
    try {
      return parseBaseLiteral(displayResult, ctx.base);
    } catch {
      return 0;
    }
  }, [ctx.mode, ctx.base, displayResult, rawNumericResult]);

  // Render cursor-marked expression cleanly inside LCD
  const exprWithCursor = useMemo(() => {
    const pos = Math.min(cursorPos, expression.length);
    return (
      <>
        <span>{expression.slice(0, pos)}</span>
        <span className="inline-block w-[1.5px] h-[1em] bg-[#152119] align-middle animate-pulse mx-[0.5px]" />
        <span>{expression.slice(pos)}</span>
      </>
    );
  }, [cursorPos, expression]);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      data-casio-capture="true"
      dir="ltr"
      aria-label="Casio fx-991ES PLUS Scientific Calculator"
      className={`select-none flex flex-col justify-between rounded-2xl focus:outline-none ${
        compact ? 'p-2 gap-1.5' : 'p-2.5 gap-1.5'
      }`}
      style={{
        color: calcPalette.textColor,
        background: `linear-gradient(180deg, ${calcPalette.topHex} 0%, ${calcPalette.bottomHex} 100%)`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16), inset 0 -2px 6px rgba(0,0,0,0.45)',
        border: `1px solid ${calcPalette.borderHex}`,
        minHeight: '100%',
      }}
    >
      {/* Top Casing Header: CASIO + fx-991ES PLUS + Solar Panel + Color & History */}
      <div className="flex items-start justify-between gap-2 px-1 shrink-0 relative">
        <div className="leading-tight">
          <div className="text-sm font-extrabold tracking-[0.14em]" style={{ color: calcPalette.textColor }}>
            CASIO
          </div>
          <div className="text-[11px] font-semibold tracking-tight" style={{ color: calcPalette.textColor }}>
            fx-991ES PLUS
          </div>
          <div className="text-[9px] italic font-bold tracking-wide" style={{ color: calcPalette.mutedTextColor }}>
            NATURAL-V.P.A.M.
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div
            className="w-24 h-6 rounded border shadow-inner flex overflow-hidden"
            style={{
              borderColor: calcPalette.borderHex,
              background:
                'repeating-linear-gradient(90deg, #3a2b25 0px, #3a2b25 14px, #291e1a 14px, #291e1a 16px)',
            }}
            aria-hidden="true"
          />
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] font-semibold" style={{ color: calcPalette.mutedTextColor }}>
              2nd edition
            </span>
            <button
              type="button"
              onClick={() => setOverlay((o) => (o === 'color' ? 'none' : 'color'))}
              title={preferences.language === 'he' ? 'צבע מחשבון' : 'Calculator Color'}
              aria-label="Calculator Color"
              className="p-1 rounded cursor-pointer transition-opacity hover:opacity-100 opacity-85"
              style={{
                backgroundColor: calcPalette.accentBg,
                color: calcPalette.textColor,
                border: `1px solid ${calcPalette.borderHex}`,
              }}
            >
              <Palette className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setOverlay((o) => (o === 'history' ? 'none' : 'history'))}
              title={preferences.language === 'he' ? 'היסטוריית חישובים' : 'Calculation History'}
              aria-label="Calculation History"
              className="p-1 rounded cursor-pointer transition-opacity hover:opacity-100 opacity-85"
              style={{
                backgroundColor: calcPalette.accentBg,
                color: calcPalette.textColor,
                border: `1px solid ${calcPalette.borderHex}`,
              }}
            >
              <History className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Inline Calculator Color Picker Popover */}
        {overlay === 'color' && (
          <div
            className="absolute top-full right-0 mt-1.5 z-40 rounded-xl p-2.5 shadow-2xl border space-y-2 w-[224px]"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.94)',
              borderColor: 'rgba(255,255,255,0.2)',
              color: '#f8fafc',
              backdropFilter: 'blur(16px)',
            }}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span>{preferences.language === 'he' ? 'צבע מחשבון' : 'Body Color'}</span>
              <button
                type="button"
                onClick={() => updatePreferences({ calculatorColor: DEFAULT_CALCULATOR_COLOR })}
                className="text-[10px] underline opacity-80 hover:opacity-100 cursor-pointer"
              >
                {preferences.language === 'he' ? 'איפוס' : 'Reset'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {CALCULATOR_COLOR_PRESETS.map((preset) => {
                const active =
                  preferences.calculatorColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preferences.language === 'he' ? preset.labelHe : preset.labelEn}
                    onClick={() => updatePreferences({ calculatorColor: preset.hex })}
                    className="w-5.5 h-5.5 rounded-full cursor-pointer border border-white/30"
                    style={{
                      backgroundColor: preset.hex,
                      boxShadow: active ? '0 0 0 2px #fff' : undefined,
                    }}
                  />
                );
              })}
              <label
                title={preferences.language === 'he' ? 'צבע חופשי' : 'Custom Color'}
                className="w-5.5 h-5.5 rounded-full overflow-hidden border border-white/40 flex items-center justify-center cursor-pointer relative bg-white/10"
              >
                <input
                  type="color"
                  value={preferences.calculatorColor}
                  onChange={(e) => updatePreferences({ calculatorColor: e.target.value })}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
                <Palette className="w-3 h-3 text-white" />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setOverlay('none')}
              className="w-full py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10.5px] font-semibold cursor-pointer"
            >
              {preferences.language === 'he' ? 'סיום' : 'Done'}
            </button>
          </div>
        )}
      </div>

      {/* Authentic Natural-V.P.A.M. Dot-Matrix LCD Screen */}
      <div
        className="rounded-lg border-2 border-zinc-900/90 px-2.5 py-2 shrink-0 flex flex-col justify-between shadow-inner relative overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, #c6d6c3 0%, #b7cab4 100%)',
          color: '#132018',
          minHeight: compact ? '78px' : '88px',
        }}
      >
        {/* Top Annunciator Bar */}
        <div className="flex items-center justify-between text-[9px] font-bold font-mono tracking-tight border-b border-[#132018]/15 pb-0.5">
          <div className="flex items-center gap-1">
            {shiftActive && (
              <span className="px-1 rounded-sm bg-[#132018] text-[#c6d6c3]">S</span>
            )}
            {alphaActive && (
              <span className="px-1 rounded-sm bg-[#7f1d4e] text-white">A</span>
            )}
            {hypActive && (
              <span className="px-1 rounded-sm bg-[#132018] text-[#c6d6c3]">HYP</span>
            )}
            {ctx.variables.M !== 0 && <span>M</span>}
            <span className="px-1 rounded-sm bg-[#132018]/10">
              {ctx.setup.angleUnit === 'Deg' ? 'D' : ctx.setup.angleUnit === 'Rad' ? 'R' : 'G'}
            </span>
            <span>{ctx.setup.displayFormat === 'MthIO' ? 'Math▲' : 'Line'}</span>
          </div>
          <div className="flex items-center gap-1">
            {ctx.setup.numberFormat !== 'Norm1' && (
              <span className="uppercase">{ctx.setup.numberFormat}</span>
            )}
            <span className="px-1 rounded-sm bg-[#132018]/15 font-extrabold">
              {ctx.mode === 'BASE-N' ? ctx.base : ctx.mode}
            </span>
          </div>
        </div>

        {/* Expression & Result Lines OR Contextual Sub-Screen */}
        {ctx.mode === 'EQN' && overlay === 'none' ? (
          <div className="py-1 space-y-1 text-[11px] font-mono">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold">EQN:</span>
              <select
                value={eqnMode}
                onChange={(e) => {
                  setEqnMode(e.target.value as EqnSubMode);
                  setEqnOutput([]);
                }}
                className="bg-[#132018]/10 rounded px-1 py-0.5 text-[10px] font-bold"
              >
                <option value="2x2">1: anX+bnY=cn</option>
                <option value="3x3">2: anX+bnY+cnZ=dn</option>
                <option value="quad">3: aX²+bX+c=0</option>
                <option value="cubic">4: aX³+bX²+cX+d=0</option>
              </select>
              <button
                type="button"
                onClick={handleSolveEqn}
                className="px-2 py-0.5 rounded bg-[#132018] text-[#c6d6c3] text-[10px] font-bold cursor-pointer"
              >
                SOLVE
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(eqnMode === '2x2'
                ? ['a₁', 'b₁', 'c₁', 'a₂', 'b₂', 'c₂']
                : eqnMode === '3x3'
                ? ['a₁', 'b₁', 'c₁', 'd₁', 'a₂', 'b₂', 'c₂', 'd₂', 'a₃', 'b₃', 'c₃', 'd₃']
                : eqnMode === 'quad'
                ? ['a', 'b', 'c']
                : ['a', 'b', 'c', 'd']
              ).map((lbl, idx) => (
                <label key={lbl} className="flex items-center gap-0.5 text-[10px]">
                  <span className="opacity-70 w-4">{lbl}</span>
                  <input
                    type="number"
                    step="any"
                    value={eqnCoeffs[idx] ?? 0}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setEqnCoeffs((prev) => {
                        const next = [...prev];
                        next[idx] = Number.isFinite(v) ? v : 0;
                        return next;
                      });
                    }}
                    className="w-full rounded bg-white/60 px-1 py-0.5 text-[10px] font-mono tabular-nums"
                  />
                </label>
              ))}
            </div>
            {eqnOutput.length > 0 && (
              <div className="pt-0.5 border-t border-[#132018]/20 font-bold leading-tight">
                {eqnOutput.map((line) => (
                  <div key={line}>{line}</div>
                ))}
              </div>
            )}
          </div>
        ) : ctx.mode === 'TABLE' && overlay === 'none' ? (
          <div className="py-1 space-y-1 text-[10px] font-mono">
            <div className="flex items-center gap-1">
              <span className="font-bold">f(X)=</span>
              <input
                type="text"
                value={tableFx}
                onChange={(e) => setTableFx(e.target.value)}
                className="flex-1 rounded bg-white/60 px-1 py-0.5"
              />
              <span className="font-bold">g(X)=</span>
              <input
                type="text"
                value={tableGx}
                onChange={(e) => setTableGx(e.target.value)}
                placeholder="opt"
                className="w-16 rounded bg-white/60 px-1 py-0.5"
              />
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                step="any"
                value={tableStart}
                onChange={(e) => setTableStart(e.target.value)}
                placeholder="Start"
                className="w-14 rounded bg-white/60 px-1 py-0.5"
              />
              <input
                type="number"
                step="any"
                value={tableEnd}
                onChange={(e) => setTableEnd(e.target.value)}
                placeholder="End"
                className="w-14 rounded bg-white/60 px-1 py-0.5"
              />
              <input
                type="number"
                step="any"
                value={tableStep}
                onChange={(e) => setTableStep(e.target.value)}
                placeholder="Step"
                className="w-14 rounded bg-white/60 px-1 py-0.5"
              />
              <button
                type="button"
                onClick={() => {
                  try {
                    setTableError('');
                    const rows = generateFunctionTable({
                      fxExpr: tableFx,
                      gxExpr: tableGx || undefined,
                      start: Number(tableStart),
                      end: Number(tableEnd),
                      step: Number(tableStep),
                      ctx,
                    });
                    setTableRows(rows);
                  } catch (err) {
                    setTableError(err instanceof Error ? err.message : 'Error');
                  }
                }}
                className="px-2 py-0.5 rounded bg-[#132018] text-[#c6d6c3] font-bold cursor-pointer"
              >
                =
              </button>
            </div>
            {tableError && <div className="font-bold text-red-900">{tableError}</div>}
            {tableRows.length > 0 && (
              <div className="max-h-16 overflow-y-auto border-t border-[#132018]/20 pt-0.5">
                {tableRows.map((r) => (
                  <div key={r.x} className="grid grid-cols-3 gap-1 tabular-nums">
                    <span>x={r.x}</span>
                    <span>
                      f={typeof r.fx === 'number' ? formatCasioNumber(r.fx, ctx.setup) : r.fx}
                    </span>
                    {r.gx !== undefined && (
                      <span>
                        g={typeof r.gx === 'number' ? formatCasioNumber(r.gx, ctx.setup) : r.gx}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              className="text-xs sm:text-[13px] font-mono min-h-[22px] break-all leading-snug pt-1"
              data-testid="casio-expression"
            >
              {expression ? exprWithCursor : <span className="opacity-45"> </span>}
            </div>

            {errorMsg ? (
              <div className="text-right font-mono font-bold text-sm text-red-950" role="alert">
                {errorMsg}
              </div>
            ) : (
              <div
                className="text-right font-mono font-bold text-base sm:text-lg tabular-nums whitespace-pre-wrap leading-tight"
                data-testid="casio-result"
              >
                {displayResult}
              </div>
            )}

            {ctx.mode === 'BASE-N' && (
              <div className="grid grid-cols-4 gap-1 pt-0.5 border-t border-[#132018]/15 text-[8.5px] font-mono tabular-nums">
                {(['DEC', 'HEX', 'BIN', 'OCT'] as NumberBase[]).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setCtx((prev) => ({ ...prev, base: b }))}
                    className={`truncate text-left px-0.5 rounded cursor-pointer ${
                      ctx.base === b ? 'bg-[#132018]/15 font-bold' : 'opacity-75'
                    }`}
                  >
                    {b}:{formatBaseValue(baseValue32, b)}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Contextual Interactive LCD Overlays (MODE, SETUP, CONST, CONV, STAT, MATRIX, VECTOR, SOLVE, HISTORY) */}
      {overlay !== 'none' && overlay !== 'color' && (
        <div
          className="rounded-lg border border-zinc-700 bg-[#1a221d] text-[#d5e6d2] p-2.5 text-xs font-mono max-h-52 overflow-y-auto space-y-2 shrink-0"
          role="region"
          aria-label={overlay}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1">
            <span className="font-bold uppercase tracking-wider text-[11px]">{overlay}</span>
            <button
              type="button"
              onClick={() => setOverlay('none')}
              className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] cursor-pointer"
            >
              ESC
            </button>
          </div>

          {overlay === 'mode' && (
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['COMP', '1: COMP'],
                  ['CMPLX', '2: CMPLX'],
                  ['STAT', '3: STAT'],
                  ['BASE-N', '4: BASE-N'],
                  ['EQN', '5: EQN'],
                  ['MATRIX', '6: MATRIX'],
                  ['TABLE', '7: TABLE'],
                  ['VECTOR', '8: VECTOR'],
                ] as Array<[CasioMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setCtx((prev) => ({ ...prev, mode: m }));
                    setErrorMsg(null);
                    if (m === 'STAT') setOverlay('stat-type');
                    else if (m === 'MATRIX') setOverlay('matrix-edit');
                    else if (m === 'VECTOR') setOverlay('vector-edit');
                    else setOverlay('none');
                  }}
                  className={`text-left px-2 py-1.5 rounded border cursor-pointer ${
                    ctx.mode === m
                      ? 'bg-emerald-700/40 border-emerald-400/50 font-bold'
                      : 'border-white/10 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {overlay === 'setup' && (
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  setCtx((p) => ({
                    ...p,
                    setup: {
                      ...p.setup,
                      displayFormat: p.setup.displayFormat === 'MthIO' ? 'LineIO' : 'MthIO',
                    },
                  }))
                }
                className="text-left px-2 py-1.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
              >
                1/2: {ctx.setup.displayFormat}
              </button>
              <button
                type="button"
                onClick={() =>
                  setCtx((p) => ({
                    ...p,
                    setup: {
                      ...p.setup,
                      angleUnit:
                        p.setup.angleUnit === 'Deg'
                          ? 'Rad'
                          : p.setup.angleUnit === 'Rad'
                          ? 'Gra'
                          : 'Deg',
                    },
                  }))
                }
                className="text-left px-2 py-1.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
              >
                3/4/5: Angle ({ctx.setup.angleUnit})
              </button>
              <button
                type="button"
                onClick={() =>
                  setCtx((p) => ({
                    ...p,
                    setup: {
                      ...p.setup,
                      numberFormat:
                        p.setup.numberFormat === 'Norm1'
                          ? 'Fix'
                          : p.setup.numberFormat === 'Fix'
                          ? 'Sci'
                          : p.setup.numberFormat === 'Sci'
                          ? 'Norm2'
                          : 'Norm1',
                    },
                  }))
                }
                className="text-left px-2 py-1.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
              >
                6/7/8: {ctx.setup.numberFormat}
              </button>
              <button
                type="button"
                onClick={() =>
                  setCtx((p) => ({
                    ...p,
                    setup: {
                      ...p.setup,
                      fractionStyle: p.setup.fractionStyle === 'd/c' ? 'ab/c' : 'd/c',
                    },
                  }))
                }
                className="text-left px-2 py-1.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
              >
                ▼1: Frac ({ctx.setup.fractionStyle})
              </button>
              <button
                type="button"
                onClick={() =>
                  setCtx((p) => ({
                    ...p,
                    setup: {
                      ...p.setup,
                      complexStyle: p.setup.complexStyle === 'a+bi' ? 'r∠θ' : 'a+bi',
                    },
                  }))
                }
                className="text-left px-2 py-1.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
              >
                ▼2: CMPLX ({ctx.setup.complexStyle})
              </button>
              <button
                type="button"
                onClick={() =>
                  setCtx((p) => ({
                    ...p,
                    setup: { ...p.setup, statFreq: !p.setup.statFreq },
                  }))
                }
                className="text-left px-2 py-1.5 rounded border border-white/10 hover:bg-white/10 cursor-pointer"
              >
                ▼3: STAT Freq ({ctx.setup.statFreq ? 'ON' : 'OFF'})
              </button>
            </div>
          )}

          {overlay === 'const' && (
            <div className="space-y-1.5">
              <input
                type="search"
                value={constQuery}
                onChange={(e) => setConstQuery(e.target.value)}
                placeholder="Search 01..40 (e.g. c0, h, G, NA)..."
                className="w-full rounded bg-black/30 px-2 py-1 text-[11px] text-white"
              />
              <div className="grid grid-cols-1 gap-1 max-h-36 overflow-y-auto">
                {SCIENTIFIC_CONSTANTS.filter(
                  (c) =>
                    !constQuery.trim() ||
                    c.code.includes(constQuery) ||
                    c.symbol.toLowerCase().includes(constQuery.toLowerCase()) ||
                    c.nameEn.toLowerCase().includes(constQuery.toLowerCase()) ||
                    c.nameHe.includes(constQuery)
                ).map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      insertToken(`Const${c.code}`);
                      setOverlay('none');
                    }}
                    className="flex items-center justify-between text-left px-2 py-1 rounded hover:bg-white/10 cursor-pointer"
                  >
                    <span>
                      {c.code}: {c.symbol} ({preferences.language === 'he' ? c.nameHe : c.nameEn})
                    </span>
                    <span className="opacity-70">{c.unit}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {overlay === 'conv' && (
            <div className="space-y-1.5">
              <input
                type="search"
                value={constQuery}
                onChange={(e) => setConstQuery(e.target.value)}
                placeholder="Search 01..40 (e.g. km, mile, °C, J)..."
                className="w-full rounded bg-black/30 px-2 py-1 text-[11px] text-white"
              />
              <div className="grid grid-cols-1 gap-1 max-h-36 overflow-y-auto">
                {METRIC_CONVERSIONS.filter(
                  (c) =>
                    !constQuery.trim() ||
                    c.code.includes(constQuery) ||
                    c.label.toLowerCase().includes(constQuery.toLowerCase())
                ).map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      insertToken(`▸Conv${c.code}`);
                      setOverlay('none');
                    }}
                    className="text-left px-2 py-1 rounded hover:bg-white/10 cursor-pointer"
                  >
                    {c.code}: {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {overlay === 'clr' && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setCtx((p) => ({ ...p, setup: createInitialCasioContext().setup }));
                  setOverlay('none');
                }}
                className="px-2 py-2 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
              >
                1: Setup
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtx((p) => ({
                    ...p,
                    variables: createInitialCasioContext().variables,
                    ans: 0,
                    preAns: 0,
                  }));
                  setOverlay('none');
                }}
                className="px-2 py-2 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
              >
                2: Memory
              </button>
              <button
                type="button"
                onClick={() => {
                  setCtx(createInitialCasioContext());
                  clearAll();
                }}
                className="px-2 py-2 rounded border border-red-400/40 text-red-200 hover:bg-red-500/20 cursor-pointer"
              >
                3: All
              </button>
            </div>
          )}

          {overlay === 'drg' && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  insertToken('°');
                  setOverlay('none');
                }}
                className="px-2 py-2 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
              >
                1: ° (Deg)
              </button>
              <button
                type="button"
                onClick={() => {
                  insertToken('*(π/180)');
                  setOverlay('none');
                }}
                className="px-2 py-2 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
              >
                2: r (Rad)
              </button>
              <button
                type="button"
                onClick={() => {
                  insertToken('*(π/200)');
                  setOverlay('none');
                }}
                className="px-2 py-2 rounded border border-white/15 hover:bg-white/10 cursor-pointer"
              >
                3: g (Gra)
              </button>
            </div>
          )}

          {(overlay === 'sto' || overlay === 'rcl') && (
            <div className="grid grid-cols-3 gap-1.5">
              {VAR_NAMES.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => handleVariableSlot(v, overlay)}
                  className="px-2 py-1.5 rounded border border-white/15 hover:bg-white/10 cursor-pointer flex justify-between"
                >
                  <span className="font-bold">{v}</span>
                  <span className="opacity-70 text-[10px]">
                    {isComplexValue(ctx.variables[v])
                      ? formatComplexCasio(ctx.variables[v] as ComplexValue, ctx.setup)
                      : formatCasioNumber(ctx.variables[v] as number, ctx.setup)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {overlay === 'solve' && (
            <div className="space-y-2">
              <div>Equation: {expression || '(enter equation first, e.g. 2*X+3=11)'}</div>
              <div className="flex items-center gap-2">
                <span>Solve for X (initial guess):</span>
                <input
                  type="number"
                  step="any"
                  value={solveGuess}
                  onChange={(e) => setSolveGuess(e.target.value)}
                  className="w-20 rounded bg-black/30 px-2 py-1 text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const res = solveEquationForX(expression, Number(solveGuess) || 0, ctx);
                      setDisplayResult(
                        `X = ${formatCasioNumber(res.root, ctx.setup)} (L-R=${formatCasioNumber(
                          res.residual,
                          ctx.setup
                        )})`
                      );
                      setRawNumericResult(res.root);
                      setCtx((p) => ({ ...p, variables: { ...p.variables, X: res.root } }));
                      setOverlay('none');
                    } catch (err) {
                      setErrorMsg(err instanceof Error ? err.message : "Can't Solve");
                      setOverlay('none');
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  =
                </button>
              </div>
            </div>
          )}

          {overlay === 'calc-vars' && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                {(['X', 'Y', 'A', 'B', 'C'] as VariableName[]).map((v) => (
                  <label key={v} className="flex items-center gap-1">
                    <span className="w-4 font-bold">{v}=</span>
                    <input
                      type="number"
                      step="any"
                      value={calcVarsDraft[v] ?? String(ctx.variables[v])}
                      onChange={(e) =>
                        setCalcVarsDraft((prev) => ({ ...prev, [v]: e.target.value }))
                      }
                      className="w-full rounded bg-black/30 px-1.5 py-0.5 text-white"
                    />
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const nextVars = { ...ctx.variables };
                  for (const [k, v] of Object.entries(calcVarsDraft)) {
                    const num = Number(v);
                    if (Number.isFinite(num)) {
                      nextVars[k as VariableName] = num;
                    }
                  }
                  const updatedCtx = { ...ctx, variables: nextVars };
                  setCtx(updatedCtx);
                  setOverlay('none');
                  try {
                    const r = evaluateCompOrCmplx(expression, updatedCtx);
                    if (typeof r === 'number') {
                      setDisplayResult(formatCasioNumber(r, updatedCtx.setup));
                      setRawNumericResult(r);
                    } else if (isComplexValue(r)) {
                      setDisplayResult(formatComplexCasio(r, updatedCtx.setup));
                      setRawNumericResult(r);
                    }
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Math ERROR');
                  }
                }}
                className="w-full py-1.5 rounded bg-emerald-600 text-white font-bold cursor-pointer"
              >
                CALC (=)
              </button>
            </div>
          )}

          {overlay === 'stat-type' && (
            <div className="grid grid-cols-2 gap-1">
              {STAT_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setCtx((p) => ({ ...p, statMode: m.id }));
                    setOverlay('stat-data');
                  }}
                  className={`text-left px-2 py-1 rounded border cursor-pointer ${
                    ctx.statMode === m.id
                      ? 'bg-emerald-700/40 border-emerald-400/50 font-bold'
                      : 'border-white/10 hover:bg-white/10'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {overlay === 'stat-data' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span>STAT ({ctx.statMode}) Data</span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setStatRowsDraft((prev) => [...prev, { x: 0, y: 0, freq: 1 }])
                    }
                    className="px-1.5 py-0.5 rounded bg-white/10 cursor-pointer"
                  >
                    + Row
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverlay('stat-menu')}
                    className="px-2 py-0.5 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                  >
                    Analyze (AC)
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                {statRowsDraft.map((row, idx) => (
                  <div key={idx} className="flex items-center gap-1">
                    <span className="w-5 opacity-60">{idx + 1}:</span>
                    <input
                      type="number"
                      step="any"
                      value={row.x}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setStatRowsDraft((p) =>
                          p.map((r, i) => (i === idx ? { ...r, x: val } : r))
                        );
                      }}
                      className="w-16 rounded bg-black/30 px-1 py-0.5 text-white"
                      aria-label={`Stat row ${idx + 1} X`}
                    />
                    {ctx.statMode !== '1-VAR' && (
                      <input
                        type="number"
                        step="any"
                        value={row.y}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setStatRowsDraft((p) =>
                            p.map((r, i) => (i === idx ? { ...r, y: val } : r))
                          );
                        }}
                        className="w-16 rounded bg-black/30 px-1 py-0.5 text-white"
                        aria-label={`Stat row ${idx + 1} Y`}
                      />
                    )}
                    {ctx.setup.statFreq && (
                      <input
                        type="number"
                        min={0}
                        value={row.freq}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value));
                          setStatRowsDraft((p) =>
                            p.map((r, i) => (i === idx ? { ...r, freq: val } : r))
                          );
                        }}
                        className="w-12 rounded bg-black/30 px-1 py-0.5 text-white"
                        aria-label={`Stat row ${idx + 1} Freq`}
                      />
                    )}
                    {statRowsDraft.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setStatRowsDraft((p) => p.filter((_, i) => i !== idx))
                        }
                        className="text-red-300 px-1 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {overlay === 'stat-menu' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setOverlay('stat-data')}
                  className="px-2 py-0.5 rounded bg-white/10 cursor-pointer"
                >
                  2: Edit Data
                </button>
                <button
                  type="button"
                  onClick={() => setOverlay('stat-type')}
                  className="px-2 py-0.5 rounded bg-white/10 cursor-pointer"
                >
                  1: Type ({ctx.statMode})
                </button>
              </div>
              {typeof statSummary === 'string' ? (
                <div className="text-red-300">{statSummary}</div>
              ) : (
                <div className="grid grid-cols-2 gap-1 text-[10.5px]">
                  <div>n = {statSummary.n}</div>
                  <div>x̄ = {formatCasioNumber(statSummary.meanX, ctx.setup)}</div>
                  <div>∑x = {formatCasioNumber(statSummary.sumX, ctx.setup)}</div>
                  <div>∑x² = {formatCasioNumber(statSummary.sumX2, ctx.setup)}</div>
                  <div>σx = {formatCasioNumber(statSummary.popStdX, ctx.setup)}</div>
                  <div>sx = {formatCasioNumber(statSummary.sampleStdX, ctx.setup)}</div>
                  <div>minX = {statSummary.minX}</div>
                  <div>maxX = {statSummary.maxX}</div>
                  {statSummary.meanY !== undefined && (
                    <>
                      <div>ȳ = {formatCasioNumber(statSummary.meanY, ctx.setup)}</div>
                      <div>∑xy = {formatCasioNumber(statSummary.sumXY ?? 0, ctx.setup)}</div>
                      <div>a = {formatCasioNumber(statSummary.regA ?? 0, ctx.setup)}</div>
                      <div>b = {formatCasioNumber(statSummary.regB ?? 0, ctx.setup)}</div>
                      {statSummary.regC !== undefined && (
                        <div>c = {formatCasioNumber(statSummary.regC, ctx.setup)}</div>
                      )}
                      {statSummary.regR !== undefined && (
                        <div>r = {formatCasioNumber(statSummary.regR, ctx.setup)}</div>
                      )}
                    </>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1 border-t border-white/10 pt-1">
                <span>Normal t:</span>
                <input
                  type="number"
                  step="any"
                  value={normalT}
                  onChange={(e) => setNormalT(e.target.value)}
                  className="w-14 rounded bg-black/30 px-1 py-0.5 text-white"
                />
                <span>P={formatCasioNumber(standardNormalCdf(Number(normalT) || 0), ctx.setup)}</span>
              </div>
            </div>
          )}

          {overlay === 'matrix-edit' && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1">
                {(['MatA', 'MatB', 'MatC'] as const).map((mName) => (
                  <button
                    key={mName}
                    type="button"
                    onClick={() => setEditingMatrix(mName)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      editingMatrix === mName ? 'bg-emerald-600 text-white' : 'bg-white/10'
                    }`}
                  >
                    {mName}
                  </button>
                ))}
                <select
                  value={`${ctx.matrices[editingMatrix].length}x${ctx.matrices[editingMatrix][0]?.length ?? 2}`}
                  onChange={(e) => {
                    const [r, c] = e.target.value.split('x').map(Number);
                    const nextM = Array.from({ length: r }, (_, ri) =>
                      Array.from({ length: c }, (__, ci) => ctx.matrices[editingMatrix][ri]?.[ci] ?? 0)
                    );
                    setCtx((p) => ({
                      ...p,
                      matrices: { ...p.matrices, [editingMatrix]: nextM },
                    }));
                  }}
                  className="ms-auto rounded bg-black/40 px-1 py-0.5 text-white"
                >
                  {['1x1', '1x2', '1x3', '2x1', '2x2', '2x3', '3x1', '3x2', '3x3'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                {ctx.matrices[editingMatrix].map((row, ri) => (
                  <div key={ri} className="flex gap-1">
                    {row.map((val, ci) => (
                      <input
                        key={ci}
                        type="number"
                        step="any"
                        value={val}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          setCtx((p) => {
                            const mat = p.matrices[editingMatrix].map((r) => [...r]);
                            mat[ri][ci] = Number.isFinite(num) ? num : 0;
                            return { ...p, matrices: { ...p.matrices, [editingMatrix]: mat } };
                          });
                        }}
                        className="w-16 rounded bg-black/30 px-1 py-0.5 text-white"
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {overlay === 'matrix-menu' && (
            <div className="grid grid-cols-3 gap-1">
              {[
                ['1: Dim/Edit', () => setOverlay('matrix-edit')],
                ['2: MatA', () => insertToken('MatA')],
                ['3: MatB', () => insertToken('MatB')],
                ['4: MatC', () => insertToken('MatC')],
                ['5: MatAns', () => insertToken('MatAns')],
                ['6: Det(', () => insertToken('Det(')],
                ['7: Trn(', () => insertToken('Trn(')],
                ['8: Inv(', () => insertToken('Inv(')],
              ].map(([label, fn]) => (
                <button
                  key={label as string}
                  type="button"
                  onClick={() => {
                    (fn as () => void)();
                    if (label !== '1: Dim/Edit') setOverlay('none');
                  }}
                  className="px-1.5 py-1 rounded bg-white/10 hover:bg-white/20 text-left cursor-pointer"
                >
                  {label as string}
                </button>
              ))}
            </div>
          )}

          {overlay === 'vector-edit' && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1">
                {(['VctA', 'VctB', 'VctC'] as const).map((vName) => (
                  <button
                    key={vName}
                    type="button"
                    onClick={() => setEditingVector(vName)}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      editingVector === vName ? 'bg-emerald-600 text-white' : 'bg-white/10'
                    }`}
                  >
                    {vName}
                  </button>
                ))}
                <select
                  value={ctx.vectors[editingVector].length}
                  onChange={(e) => {
                    const dim = Number(e.target.value);
                    const nextV = Array.from({ length: dim }, (_, i) => ctx.vectors[editingVector][i] ?? 0);
                    setCtx((p) => ({ ...p, vectors: { ...p.vectors, [editingVector]: nextV } }));
                  }}
                  className="ms-auto rounded bg-black/40 px-1 py-0.5 text-white"
                >
                  <option value={2}>2D</option>
                  <option value={3}>3D</option>
                </select>
              </div>
              <div className="flex gap-1">
                {ctx.vectors[editingVector].map((val, idx) => (
                  <input
                    key={idx}
                    type="number"
                    step="any"
                    value={val}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      setCtx((p) => {
                        const vec = [...p.vectors[editingVector]];
                        vec[idx] = Number.isFinite(num) ? num : 0;
                        return { ...p, vectors: { ...p.vectors, [editingVector]: vec } };
                      });
                    }}
                    className="w-16 rounded bg-black/30 px-1 py-0.5 text-white"
                  />
                ))}
              </div>
            </div>
          )}

          {overlay === 'vector-menu' && (
            <div className="grid grid-cols-3 gap-1">
              {[
                ['1: Dim/Edit', () => setOverlay('vector-edit')],
                ['2: VctA', () => insertToken('VctA')],
                ['3: VctB', () => insertToken('VctB')],
                ['4: VctC', () => insertToken('VctC')],
                ['5: VctAns', () => insertToken('VctAns')],
                ['6: Dot •', () => insertToken(' • ')],
                ['7: Abs(', () => insertToken('Abs(')],
              ].map(([label, fn]) => (
                <button
                  key={label as string}
                  type="button"
                  onClick={() => {
                    (fn as () => void)();
                    if (label !== '1: Dim/Edit') setOverlay('none');
                  }}
                  className="px-1.5 py-1 rounded bg-white/10 hover:bg-white/20 text-left cursor-pointer"
                >
                  {label as string}
                </button>
              ))}
            </div>
          )}

          {overlay === 'base-logic' && (
            <div className="grid grid-cols-3 gap-1">
              {[' and ', ' or ', ' xor ', ' xnor ', 'Not(', 'Neg('].map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => {
                    insertToken(op);
                    setOverlay('none');
                  }}
                  className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 cursor-pointer"
                >
                  {op.trim()}
                </button>
              ))}
            </div>
          )}

          {overlay === 'history' && (
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <span>History ({history.length})</span>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHistory([])}
                    className="inline-flex items-center gap-1 text-red-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <div className="opacity-60 py-2">No calculations yet</div>
              ) : (
                history.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => {
                      setExpression(h.expr.replace(/^(DEC|HEX|BIN|OCT): /, ''));
                      setDisplayResult(h.result);
                      setOverlay('none');
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-white/10 flex justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{h.expr}</span>
                    <span className="font-bold shrink-0">{h.result}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Top Hardware Row: SHIFT, ALPHA, Silver 4-Way D-Pad, MODE/SETUP, ON */}
      <div className="grid grid-cols-5 items-center gap-1.5 px-0.5 shrink-0">
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[8.5px] font-bold text-amber-300 tracking-tight">SHIFT</span>
          <button
            type="button"
            onClick={() => {
              setShiftActive((s) => !s);
              setAlphaActive(false);
            }}
            aria-label="SHIFT"
            aria-pressed={shiftActive}
            className={`w-8 h-6 rounded-full border border-black/60 shadow cursor-pointer transition-transform active:scale-95 ${
              shiftActive ? 'ring-2 ring-amber-400' : ''
            }`}
            style={{ background: 'linear-gradient(180deg, #d7dbe0 0%, #8f96a0 100%)' }}
          />
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[8.5px] font-bold text-pink-400 tracking-tight">ALPHA</span>
          <button
            type="button"
            onClick={() => {
              setAlphaActive((a) => !a);
              setShiftActive(false);
            }}
            aria-label="ALPHA"
            aria-pressed={alphaActive}
            className={`w-8 h-6 rounded-full border border-black/60 shadow cursor-pointer transition-transform active:scale-95 ${
              alphaActive ? 'ring-2 ring-pink-400' : ''
            }`}
            style={{ background: 'linear-gradient(180deg, #d7dbe0 0%, #8f96a0 100%)' }}
          />
        </div>

        {/* 4-Way Metallic REPLAY D-Pad */}
        <div className="flex items-center justify-center">
          <div className="relative w-16 h-11 rounded-full bg-zinc-900/90 border border-zinc-700/80 flex items-center justify-center shadow-inner">
            <button
              type="button"
              onClick={() => {
                if (history.length > 0) {
                  const nextIdx = Math.min(history.length - 1, historyIdx + 1);
                  setHistoryIdx(nextIdx);
                  setExpression(history[nextIdx].expr.replace(/^(DEC|HEX|BIN|OCT): /, ''));
                  setDisplayResult(history[nextIdx].result);
                }
              }}
              aria-label="Replay Up"
              className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] text-zinc-200 hover:text-amber-300 px-1.5 cursor-pointer"
            >
              ▲
            </button>
            <button
              type="button"
              onClick={() => {
                if (historyIdx > 0) {
                  const nextIdx = historyIdx - 1;
                  setHistoryIdx(nextIdx);
                  setExpression(history[nextIdx].expr.replace(/^(DEC|HEX|BIN|OCT): /, ''));
                  setDisplayResult(history[nextIdx].result);
                }
              }}
              aria-label="Replay Down"
              className="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[9px] text-zinc-200 hover:text-amber-300 px-1.5 cursor-pointer"
            >
              ▼
            </button>
            <button
              type="button"
              onClick={() => setCursorPos((p) => Math.max(0, p - 1))}
              aria-label="Cursor Left"
              className="absolute left-1 top-1/2 -translate-y-1/2 text-[9px] text-zinc-200 hover:text-amber-300 py-1 cursor-pointer"
            >
              ◀
            </button>
            <button
              type="button"
              onClick={() => setCursorPos((p) => Math.min(expression.length, p + 1))}
              aria-label="Cursor Right"
              className="absolute right-1 top-1/2 -translate-y-1/2 text-[9px] text-zinc-200 hover:text-amber-300 py-1 cursor-pointer"
            >
              ▶
            </button>
            <span className="text-[7px] text-zinc-500 font-bold">REPLAY</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <div className="flex items-center gap-0.5 text-[7.5px] font-bold">
            <span className="text-zinc-200">MODE</span>
            <span className="text-amber-300">SETUP</span>
          </div>
          <button
            type="button"
            onClick={() =>
              pressFunctionKey({
                normal: () => setOverlay((o) => (o === 'mode' ? 'none' : 'mode')),
                shift: () => setOverlay((o) => (o === 'setup' ? 'none' : 'setup')),
              })
            }
            aria-label="MODE SETUP"
            className="w-8 h-6 rounded-full border border-black/60 shadow cursor-pointer transition-transform active:scale-95"
            style={{ background: 'linear-gradient(180deg, #d7dbe0 0%, #8f96a0 100%)' }}
          />
        </div>

        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[8.5px] font-bold text-zinc-200 tracking-tight">ON</span>
          <button
            type="button"
            onClick={clearAll}
            aria-label="ON Reset"
            className="w-8 h-6 rounded-full border border-black/60 shadow cursor-pointer transition-transform active:scale-95 flex items-center justify-center"
            style={{ background: 'linear-gradient(180deg, #d7dbe0 0%, #8f96a0 100%)' }}
          >
            <RotateCcw className="w-2.5 h-2.5 text-zinc-800" />
          </button>
        </div>
      </div>

      {/* Scientific 6-Column Function Keypad (matches fx-991ES PLUS layout) */}
      <div className="grid grid-cols-6 gap-x-1 gap-y-1 shrink-0">
        {/* Row 1: CALC, ∫, (spacer under D-pad), (spacer), x⁻¹, log_b */}
        <CasioSciKey
          label="CALC"
          shiftLabel="SOLVE"
          alphaLabel="="
          onClick={() =>
            pressFunctionKey({
              normal: () => setOverlay((o) => (o === 'calc-vars' ? 'none' : 'calc-vars')),
              shift: () => setOverlay((o) => (o === 'solve' ? 'none' : 'solve')),
              alpha: () => insertToken('='),
            })
          }
        />
        <CasioSciKey
          label="∫□"
          shiftLabel="d/dx"
          alphaLabel=":"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('∫(X,0,1)'),
              shift: () => insertToken('d/dx(X,0)'),
              alpha: () => insertToken(','),
            })
          }
        />
        <div />
        <div />
        <CasioSciKey
          label={<>x<sup className="text-[8px]">−1</sup></>}
          ariaLabel="x⁻¹"
          shiftLabel="x!"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('⁻¹'),
              shift: () => insertToken('!'),
            })
          }
        />
        <CasioSciKey
          label={<>log<sub className="text-[7px]">■</sub>□</>}
          ariaLabel="log□"
          shiftLabel="∑"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('log_2('),
              shift: () => insertToken('∑(X,1,10)'),
            })
          }
        />

        {/* Row 2: a/b, √, x², x^□, log, ln */}
        <CasioSciKey
          label="a/b"
          shiftLabel="ab/c"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('⁄'),
              shift: () => insertToken('⌟'),
            })
          }
        />
        <CasioSciKey
          label="√□"
          shiftLabel="³√□"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('√('),
              shift: () => insertToken('³√('),
            })
          }
        />
        <CasioSciKey
          label={<>x<sup className="text-[8px]">2</sup></>}
          ariaLabel="x²"
          shiftLabel="x³"
          baseLabel="DEC"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('²'),
              shift: () => insertToken('³'),
              baseN: () => setCtx((p) => ({ ...p, base: 'DEC' })),
            })
          }
        />
        <CasioSciKey
          label={<>x<sup className="text-[8px]">■</sup></>}
          ariaLabel="x^□"
          shiftLabel="ⁿ√"
          baseLabel="HEX"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('^('),
              shift: () => insertToken('^(1÷'),
              baseN: () => setCtx((p) => ({ ...p, base: 'HEX' })),
            })
          }
        />
        <CasioSciKey
          label="log"
          shiftLabel="10^x"
          baseLabel="BIN"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('log('),
              shift: () => insertToken('10^('),
              baseN: () => setCtx((p) => ({ ...p, base: 'BIN' })),
            })
          }
        />
        <CasioSciKey
          label="ln"
          shiftLabel="e^x"
          baseLabel="OCT"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('ln('),
              shift: () => insertToken('e^('),
              baseN: () => setCtx((p) => ({ ...p, base: 'OCT' })),
            })
          }
        />

        {/* Row 3: (-), °′″, hyp, sin, cos, tan */}
        <CasioSciKey
          label="(−)"
          shiftLabel="∠"
          alphaLabel="A"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('−'),
              shift: () => insertToken('∠'),
              alpha: () => handleVariableSlot('A', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="°′″"
          shiftLabel="←"
          alphaLabel="B"
          onClick={() =>
            pressFunctionKey({
              normal: handleDmsToggle,
              shift: handleDmsToggle,
              alpha: () => handleVariableSlot('B', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="hyp"
          shiftLabel="Abs"
          alphaLabel="C"
          onClick={() =>
            pressFunctionKey({
              normal: () => setHypActive((h) => !h),
              shift: () => insertToken('abs('),
              alpha: () => handleVariableSlot('C', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="sin"
          shiftLabel="sin⁻¹"
          alphaLabel="D"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('sin('),
              shift: () => insertToken(hypActive ? 'asinh(' : 'sin⁻¹('),
              hyp: () => insertToken('sinh('),
              alpha: () => handleVariableSlot('D', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="cos"
          shiftLabel="cos⁻¹"
          alphaLabel="E"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('cos('),
              shift: () => insertToken(hypActive ? 'acosh(' : 'cos⁻¹('),
              hyp: () => insertToken('cosh('),
              alpha: () => handleVariableSlot('E', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="tan"
          shiftLabel="tan⁻¹"
          alphaLabel="F"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('tan('),
              shift: () => insertToken(hypActive ? 'atanh(' : 'tan⁻¹('),
              hyp: () => insertToken('tanh('),
              alpha: () => handleVariableSlot('F', 'insert'),
            })
          }
        />

        {/* Row 4: RCL, ENG, (, ), S⇔D, M+ */}
        <CasioSciKey
          label="RCL"
          shiftLabel="STO"
          onClick={() =>
            pressFunctionKey({
              normal: () => setOverlay((o) => (o === 'rcl' ? 'none' : 'rcl')),
              shift: () => setOverlay((o) => (o === 'sto' ? 'none' : 'sto')),
            })
          }
        />
        <CasioSciKey
          label="ENG"
          shiftLabel="←"
          alphaLabel="i"
          onClick={() =>
            pressFunctionKey({
              normal: () => handleEngStep(1),
              shift: () => handleEngStep(-1),
              alpha: () => insertToken('i'),
            })
          }
        />
        <CasioSciKey
          label="("
          shiftLabel="%"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('('),
              shift: () => insertToken('%'),
            })
          }
        />
        <CasioSciKey
          label=")"
          shiftLabel=","
          alphaLabel="X"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken(')'),
              shift: () => insertToken(','),
              alpha: () => handleVariableSlot('X', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="S⇔D"
          shiftLabel="a/b"
          alphaLabel="Y"
          onClick={() =>
            pressFunctionKey({
              normal: toggleSD,
              shift: () => {
                setCtx((p) => ({
                  ...p,
                  setup: {
                    ...p.setup,
                    fractionStyle: p.setup.fractionStyle === 'd/c' ? 'ab/c' : 'd/c',
                  },
                }));
                toggleSD();
              },
              alpha: () => handleVariableSlot('Y', 'insert'),
            })
          }
        />
        <CasioSciKey
          label="M+"
          shiftLabel="M-"
          alphaLabel="M"
          onClick={() =>
            pressFunctionKey({
              normal: () =>
                setCtx((p) => {
                  const add = typeof p.ans === 'number' ? p.ans : 0;
                  const cur = typeof p.variables.M === 'number' ? p.variables.M : 0;
                  return { ...p, variables: { ...p.variables, M: cur + add } };
                }),
              shift: () =>
                setCtx((p) => {
                  const sub = typeof p.ans === 'number' ? p.ans : 0;
                  const cur = typeof p.variables.M === 'number' ? p.variables.M : 0;
                  return { ...p, variables: { ...p.variables, M: cur - sub } };
                }),
              alpha: () => handleVariableSlot('M', 'insert'),
            })
          }
        />
      </div>

      {/* Main 5-Column Numeric & Basic Operator Keypad */}
      <div className="grid grid-cols-5 gap-x-1.5 gap-y-1 shrink-0">
        {/* 7, 8, 9, DEL, AC */}
        <CasioNumKey
          label="7"
          shiftLabel="CONST"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('7'),
              shift: () => {
                setConstQuery('');
                setOverlay((o) => (o === 'const' ? 'none' : 'const'));
              },
            })
          }
        />
        <CasioNumKey
          label="8"
          shiftLabel="CONV"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('8'),
              shift: () => {
                setConstQuery('');
                setOverlay((o) => (o === 'conv' ? 'none' : 'conv'));
              },
            })
          }
        />
        <CasioNumKey
          label="9"
          shiftLabel="CLR"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('9'),
              shift: () => setOverlay((o) => (o === 'clr' ? 'none' : 'clr')),
            })
          }
        />
        <CasioNumKey
          label="DEL"
          shiftLabel="INS"
          tone="green"
          onClick={() => pressFunctionKey({ normal: backspace, shift: backspace })}
        />
        <CasioNumKey
          label="AC"
          shiftLabel="OFF"
          tone="green"
          onClick={() => pressFunctionKey({ normal: clearAll, shift: clearAll })}
        />

        {/* 4, 5, 6, ×, ÷ */}
        <CasioNumKey
          label="4"
          shiftLabel="MATRIX"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('4'),
              shift: () => setOverlay((o) => (o === 'matrix-menu' ? 'none' : 'matrix-menu')),
            })
          }
        />
        <CasioNumKey
          label="5"
          shiftLabel="VECTOR"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('5'),
              shift: () => setOverlay((o) => (o === 'vector-menu' ? 'none' : 'vector-menu')),
            })
          }
        />
        <CasioNumKey label="6" onClick={() => pressFunctionKey({ normal: () => insertToken('6') })} />
        <CasioNumKey
          label="×"
          shiftLabel="nPr"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('×'),
              shift: () => insertToken('P'),
            })
          }
        />
        <CasioNumKey
          label="÷"
          shiftLabel="nCr"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('÷'),
              shift: () => insertToken('C'),
            })
          }
        />

        {/* 1, 2, 3, +, − */}
        <CasioNumKey
          label="1"
          shiftLabel="STAT"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('1'),
              shift: () => setOverlay((o) => (o === 'stat-menu' ? 'none' : 'stat-menu')),
            })
          }
        />
        <CasioNumKey
          label="2"
          shiftLabel="CMPLX"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('2'),
              shift: () => {
                if (overlay === 'none') {
                  insertToken(ctx.mode === 'CMPLX' ? 'arg(' : 'i');
                } else {
                  setOverlay('none');
                }
              },
            })
          }
        />
        <CasioNumKey
          label="3"
          shiftLabel="BASE"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('3'),
              shift: () => setOverlay((o) => (o === 'base-logic' ? 'none' : 'base-logic')),
            })
          }
        />
        <CasioNumKey
          label="+"
          shiftLabel="Pol"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('+'),
              shift: () => insertToken('Pol('),
            })
          }
        />
        <CasioNumKey
          label="−"
          shiftLabel="Rec"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('−'),
              shift: () => insertToken('Rec('),
            })
          }
        />

        {/* 0, ., ×10ˣ, Ans, = */}
        <CasioNumKey
          label="0"
          shiftLabel="Rnd"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('0'),
              shift: () => insertToken('Rnd('),
            })
          }
        />
        <CasioNumKey
          label="."
          shiftLabel="Ran#"
          alphaLabel="RanInt"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('.'),
              shift: () => insertToken('Ran()'),
              alpha: () => insertToken('RanInt('),
            })
          }
        />
        <CasioNumKey
          label={<>×10<sup className="text-[8.5px]">x</sup></>}
          ariaLabel="×10ˣ"
          shiftLabel="π"
          alphaLabel="e"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('×10^'),
              shift: () => insertToken('π'),
              alpha: () => insertToken('e'),
            })
          }
        />
        <CasioNumKey
          label="Ans"
          shiftLabel="DRG▸"
          onClick={() =>
            pressFunctionKey({
              normal: () => insertToken('Ans'),
              shift: () => setOverlay((o) => (o === 'drg' ? 'none' : 'drg')),
            })
          }
        />
        <CasioNumKey
          label="="
          shiftLabel="≈"
          onClick={() =>
            pressFunctionKey({
              normal: () => evaluateCurrentExpression(),
              shift: () => {
                evaluateCurrentExpression();
                setFractionMode(false);
              },
            })
          }
        />
      </div>
    </div>
  );
};

const CasioSciKey: React.FC<{
  label: React.ReactNode;
  ariaLabel?: string;
  shiftLabel?: string;
  alphaLabel?: string;
  baseLabel?: string;
  onClick: () => void;
}> = ({ label, ariaLabel, shiftLabel, alphaLabel, baseLabel, onClick }) => (
  <div className="flex flex-col items-center gap-[1px]">
    <div className="h-3 flex items-center justify-center gap-1 text-[8px] font-bold leading-none whitespace-nowrap">
      {shiftLabel && <span className="text-amber-300">{shiftLabel}</span>}
      {alphaLabel && <span className="text-pink-400">{alphaLabel}</span>}
      {baseLabel && <span className="text-sky-300">{baseLabel}</span>}
    </div>
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="w-full h-[25px] rounded-md text-[10.5px] font-semibold text-white border border-black/80 shadow-sm cursor-pointer transition-transform active:scale-95 flex items-center justify-center hover:brightness-125"
      style={{ background: 'linear-gradient(180deg, #25282e 0%, #14161a 100%)' }}
    >
      {label}
    </button>
  </div>
);

const CasioNumKey: React.FC<{
  label: React.ReactNode;
  ariaLabel?: string;
  shiftLabel?: string;
  alphaLabel?: string;
  tone?: 'default' | 'green';
  onClick: () => void;
}> = ({ label, ariaLabel, shiftLabel, alphaLabel, tone = 'default', onClick }) => (
  <div className="flex flex-col items-center gap-[1px]">
    <div className="h-3 flex items-center justify-center gap-1 text-[8px] font-bold leading-none whitespace-nowrap">
      {shiftLabel && <span className="text-amber-300">{shiftLabel}</span>}
      {alphaLabel && <span className="text-pink-400">{alphaLabel}</span>}
    </div>
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`w-full h-[29px] rounded-md text-xs font-bold border shadow-sm cursor-pointer transition-transform active:scale-95 flex items-center justify-center hover:brightness-110 ${
        tone === 'green'
          ? 'text-zinc-950 border-lime-700/70'
          : 'text-white border-zinc-900'
      }`}
      style={{
        background:
          tone === 'green'
            ? 'linear-gradient(180deg, #b8e25f 0%, #8bc34a 100%)'
            : 'linear-gradient(180deg, #7f8691 0%, #5e646e 100%)',
      }}
    >
      {label}
    </button>
  </div>
);
