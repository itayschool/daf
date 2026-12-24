import { create, all, type Complex as MathComplex } from 'mathjs';
import { METRIC_CONVERSIONS, SCIENTIFIC_CONSTANTS } from './constantsAndConversions';

const math = create(all, {});

export type CasioMode =
  | 'COMP'
  | 'CMPLX'
  | 'STAT'
  | 'BASE-N'
  | 'EQN'
  | 'MATRIX'
  | 'TABLE'
  | 'VECTOR';

export type AngleUnit = 'Deg' | 'Rad' | 'Gra';
export type DisplayFormat = 'MthIO' | 'LineIO';
export type NumberFormat = 'Norm1' | 'Norm2' | 'Fix' | 'Sci';
export type FractionStyle = 'ab/c' | 'd/c';
export type ComplexDisplayStyle = 'a+bi' | 'r∠θ';
export type NumberBase = 'DEC' | 'HEX' | 'BIN' | 'OCT';

export type StatSubMode =
  | '1-VAR'
  | 'A+BX'
  | '_+CX2'
  | 'lnX'
  | 'e^X'
  | 'A·B^X'
  | 'A·X^B'
  | '1/X';

export type EqnSubMode = '2x2' | '3x3' | 'quad' | 'cubic';

export interface CasioSetup {
  displayFormat: DisplayFormat;
  angleUnit: AngleUnit;
  numberFormat: NumberFormat;
  fixDigits: number;
  sciDigits: number;
  fractionStyle: FractionStyle;
  complexStyle: ComplexDisplayStyle;
  statFreq: boolean;
}

export type VariableName = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'X' | 'Y' | 'M';

export type VariableMap = Record<VariableName, number | ComplexValue>;

export interface ComplexValue {
  re: number;
  im: number;
}

export interface StatRow {
  x: number;
  y: number;
  freq: number;
}

export type MatrixName = 'MatA' | 'MatB' | 'MatC' | 'MatAns';
export type VectorName = 'VctA' | 'VctB' | 'VctC' | 'VctAns';

export interface CasioContextState {
  mode: CasioMode;
  base: NumberBase;
  setup: CasioSetup;
  variables: VariableMap;
  ans: number | ComplexValue;
  preAns: number | ComplexValue;
  matrices: Record<MatrixName, number[][]>;
  vectors: Record<VectorName, number[]>;
  statMode: StatSubMode;
  statRows: StatRow[];
}

export const DEFAULT_CASIO_SETUP: CasioSetup = {
  displayFormat: 'MthIO',
  angleUnit: 'Deg',
  numberFormat: 'Norm1',
  fixDigits: 2,
  sciDigits: 3,
  fractionStyle: 'd/c',
  complexStyle: 'a+bi',
  statFreq: false,
};

export function createInitialCasioContext(): CasioContextState {
  return {
    mode: 'COMP',
    base: 'DEC',
    setup: { ...DEFAULT_CASIO_SETUP },
    variables: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, X: 0, Y: 0, M: 0 },
    ans: 0,
    preAns: 0,
    matrices: {
      MatA: [
        [1, 0],
        [0, 1],
      ],
      MatB: [
        [1, 0],
        [0, 1],
      ],
      MatC: [
        [0, 0],
        [0, 0],
      ],
      MatAns: [[0]],
    },
    vectors: {
      VctA: [1, 0, 0],
      VctB: [0, 1, 0],
      VctC: [0, 0, 1],
      VctAns: [0, 0, 0],
    },
    statMode: '1-VAR',
    statRows: [],
  };
}

export function isComplexValue(v: unknown): v is ComplexValue {
  return Boolean(v && typeof v === 'object' && 're' in v && 'im' in v);
}

function toRadians(val: number, unit: AngleUnit): number {
  if (unit === 'Deg') return (val * Math.PI) / 180;
  if (unit === 'Gra') return (val * Math.PI) / 200;
  return val;
}

function fromRadians(rad: number, unit: AngleUnit): number {
  if (unit === 'Deg') return (rad * 180) / Math.PI;
  if (unit === 'Gra') return (rad * 200) / Math.PI;
  return rad;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) {
    throw new Error('Math ERROR');
  }
  let res = 1;
  for (let i = 2; i <= n; i += 1) res *= i;
  return res;
}

function nPr(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('Math ERROR');
  }
  let res = 1;
  for (let i = 0; i < r; i += 1) res *= n - i;
  return res;
}

function nCr(n: number, r: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(r) || n < 0 || r < 0 || r > n) {
    throw new Error('Math ERROR');
  }
  const k = Math.min(r, n - r);
  let num = 1;
  let den = 1;
  for (let i = 1; i <= k; i += 1) {
    num *= n - (k - i);
    den *= i;
  }
  return Math.round(num / den);
}

function cleanZero(n: number): number {
  if (Math.abs(n) < 1e-12) return 0;
  const rounded = Number(n.toPrecision(13));
  return Math.abs(n - rounded) < 1e-13 ? rounded : n;
}

export function formatCasioNumber(value: number, setup: CasioSetup): string {
  if (!Number.isFinite(value)) return 'Math ERROR';
  const v = cleanZero(value);
  if (setup.numberFormat === 'Fix') {
    return v.toFixed(Math.min(9, Math.max(0, setup.fixDigits)));
  }
  if (setup.numberFormat === 'Sci') {
    const digits = Math.min(9, Math.max(0, setup.sciDigits));
    return v.toExponential(Math.max(0, digits - 1));
  }
  const abs = Math.abs(v);
  if (abs !== 0) {
    const threshold = setup.numberFormat === 'Norm1' ? 1e-2 : 1e-9;
    if (abs < threshold || abs >= 1e10) {
      return Number(v.toPrecision(10)).toExponential();
    }
  }
  return String(Number(v.toPrecision(10)));
}

export function formatComplexCasio(c: ComplexValue, setup: CasioSetup): string {
  const re = cleanZero(c.re);
  const im = cleanZero(c.im);
  if (Math.abs(im) < 1e-11) {
    return formatCasioNumber(re, setup);
  }
  if (setup.complexStyle === 'r∠θ') {
    const r = Math.hypot(re, im);
    const theta = fromRadians(Math.atan2(im, re), setup.angleUnit);
    return `${formatCasioNumber(r, setup)}∠${formatCasioNumber(theta, setup)}`;
  }
  const reStr = Math.abs(re) < 1e-11 ? '' : formatCasioNumber(re, setup);
  const absIm = Math.abs(im);
  const imMag = Math.abs(absIm - 1) < 1e-11 ? '' : formatCasioNumber(absIm, setup);
  if (!reStr) {
    return `${im < 0 ? '−' : ''}${imMag}i`;
  }
  return `${reStr}${im < 0 ? '−' : '+'}${imMag}i`;
}

// Continued-fraction S<=>D rational approximation
export function toFractionRepresentation(
  value: number,
  style: FractionStyle = 'd/c'
): string | null {
  if (!Number.isFinite(value)) return null;
  if (Math.abs(value - Math.round(value)) < 1e-11) {
    return String(Math.round(value));
  }

  // Check clean multiple of pi (e.g., 1/2 π, 2/3 π)
  const piRatio = value / Math.PI;
  const piFrac = approximateFraction(piRatio, 200);
  if (piFrac && Math.abs(piRatio - piFrac.num / piFrac.den) < 1e-10) {
    const sign = piFrac.num < 0 ? '−' : '';
    const absN = Math.abs(piFrac.num);
    if (piFrac.den === 1) return `${sign}${absN === 1 ? '' : absN}π`;
    return `${sign}${absN === 1 ? '' : absN}π/${piFrac.den}`;
  }

  // Check clean sqrt(k) multiples (e.g., sqrt(2)/2, sqrt(3), 2*sqrt(3)/3)
  for (const rad of [2, 3, 5, 6, 7, 10]) {
    const ratio = value / Math.sqrt(rad);
    const f = approximateFraction(ratio, 48);
    if (f && Math.abs(ratio - f.num / f.den) < 1e-10) {
      const sign = f.num < 0 ? '−' : '';
      const absN = Math.abs(f.num);
      const top = `${absN === 1 ? '' : absN}√${rad}`;
      return f.den === 1 ? `${sign}${top}` : `${sign}${top}/${f.den}`;
    }
  }

  const frac = approximateFraction(value, 10000);
  if (!frac) return null;
  const sign = frac.num < 0 ? '−' : '';
  const absN = Math.abs(frac.num);
  if (frac.den === 1) return `${sign}${absN}`;
  if (style === 'ab/c' && absN > frac.den) {
    const whole = Math.floor(absN / frac.den);
    const rem = absN % frac.den;
    return `${sign}${whole}⌟${rem}⌟${frac.den}`;
  }
  return `${sign}${absN}⁄${frac.den}`;
}

function approximateFraction(x: number, maxDen: number): { num: number; den: number } | null {
  const sign = x < 0 ? -1 : 1;
  let val = Math.abs(x);
  let h1 = 1;
  let h0 = 0;
  let k1 = 0;
  let k0 = 1;
  let b = val;

  for (let i = 0; i < 24; i += 1) {
    const a = Math.floor(b);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    h0 = h1;
    h1 = h2;
    k0 = k1;
    k1 = k2;
    const frac = b - a;
    if (Math.abs(val - h1 / k1) < 1e-10 || frac < 1e-12) break;
    b = 1 / frac;
  }

  if (k1 === 0 || Math.abs(val - h1 / k1) > 1e-8) return null;
  return { num: sign * h1, den: k1 };
}

export function formatDms(degDecimal: number): string {
  if (!Number.isFinite(degDecimal)) return 'Math ERROR';
  const sign = degDecimal < 0 ? '−' : '';
  const abs = Math.abs(degDecimal);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = cleanZero((mFloat - m) * 60);
  const sStr = Number(s.toFixed(2));
  return `${sign}${d}°${m}′${sStr}″`;
}

export function formatEngineering(value: number, shiftOffset = 0): string {
  if (!Number.isFinite(value)) return 'Math ERROR';
  if (value === 0) return '0×10⁰';
  const baseExp = Math.floor(Math.log10(Math.abs(value)) / 3) * 3;
  const targetExp = baseExp + shiftOffset * 3;
  const mantissa = value / Math.pow(10, targetExp);
  return `${Number(mantissa.toPrecision(10))}×10^(${targetExp})`;
}

// Preprocess Casio expression syntax into evaluable mathjs string
export function preprocessCasioExpression(raw: string, ctx: CasioContextState): string {
  let s = raw
    .replace(/×10\^/g, '*10^')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/–/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\(/g, 'sqrt(')
    .replace(/³√\(/g, 'cbrt(')
    .replace(/√(\d+(?:\.\d+)?)/g, 'sqrt($1)')
    .replace(/sin⁻¹\(/g, 'asin(')
    .replace(/cos⁻¹\(/g, 'acos(')
    .replace(/tan⁻¹\(/g, 'atan(')
    .replace(/sinh⁻¹\(/g, 'asinh(')
    .replace(/cosh⁻¹\(/g, 'acosh(')
    .replace(/tanh⁻¹\(/g, 'atanh(')
    .replace(/⁻¹/g, '^(-1)')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');

  // Replace DMS literals: 30°15′0″ -> dms(30,15,0)
  s = s.replace(
    /(\d+(?:\.\d+)?)°(?:(\d+(?:\.\d+)?)′)?(?:(\d+(?:\.\d+)?)″)?/g,
    (_m, d, min, sec) => `dms(${d},${min || 0},${sec || 0})`
  );

  // Replace polar angle syntax a∠b -> polar(a,b)
  s = s.replace(
    /(\d+(?:\.\d+)?|[A-Za-z_]\w*|\([^)]+\))∠(-?\d+(?:\.\d+)?|\([^)]+\))/g,
    'polar($1,$2)'
  );

  // Replace constants: Const01..Const40 -> numeric value
  s = s.replace(/\bConst(\d{2})\b/g, (_m, code) => {
    const found = SCIENTIFIC_CONSTANTS.find((c) => c.code === code);
    if (!found) throw new Error('Syntax ERROR');
    return `(${found.value})`;
  });

  // Replace conversions: <expr>▸ConvNN -> conv(expr, NN)
  s = s.replace(
    /(-?\d+(?:\.\d+)?|\([^)]+\)|Ans|PreAns|[A-FXYM])▸Conv(\d{2})/g,
    'conv($1,"$2")'
  );

  // Replace custom calculus/summation templates if typed directly:
  // d/dx(expr, x0) -> numDeriv("expr", x0)
  // ∫(expr, a, b) -> numInteg("expr", a, b)
  // ∑(expr, a, b) -> numSum("expr", a, b)
  s = rewriteCallWithStringExpr(s, 'd/dx(', 'numDeriv(');
  s = rewriteCallWithStringExpr(s, '∫(', 'numInteg(');
  s = rewriteCallWithStringExpr(s, '∑(', 'numSum(');

  // Replace mixed fraction shorthand: 1⌟2⌟3 -> (1 + 2/3), 2⁄3 -> (2/3)
  s = s.replace(/(\d+)⌟(\d+)⌟(\d+)/g, '($1+($2)/($3))');
  s = s.replace(/(\d+)⁄(\d+)/g, '(($1)/($2))');

  // Replace % suffix on numbers/parentheses -> *0.01
  s = s.replace(/(\d+(?:\.\d+)?|\))%/g, '($1*0.01)');

  // Replace trailing factorial: x! -> fact(x)
  s = s.replace(/(\d+|\([^)]+\))!/g, 'fact($1)');

  // Replace nPr and nCr: 5P2 -> nPr(5,2), 5C2 -> nCr(5,2)
  s = s.replace(/(\d+(?:\.\d+)?|\([^)]+\))P(\d+(?:\.\d+)?|\([^)]+\))/g, 'nPr($1,$2)');
  s = s.replace(/(\d+(?:\.\d+)?|\([^)]+\))C(\d+(?:\.\d+)?|\([^)]+\))/g, 'nCr($1,$2)');

  // Replace log_b(x) syntax: log(base,val) handled natively or logBase(b,x)
  s = s.replace(/\blog_(\d+(?:\.\d+)?|\([^)]+\))\(/g, 'logBase($1,');

  // Implicit multiplication for numbers/parens before functions/vars/constants (except scientific notation e)
  s = s.replace(/(\d|\))(?=(pi|e(?![+-]?\d)|Ans|PreAns|sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|ln|log|sqrt|cbrt|abs|\())/g, '$1*');
  s = s.replace(/(\d)([A-FXYM])\b/g, '$1*$2');
  s = s.replace(/\)(?=[A-FXYM0-9])/g, ')*');

  // Ensure BASE-N is not fed into floating preprocess unexpectedly
  void ctx;
  return s;
}

function rewriteCallWithStringExpr(source: string, prefix: string, targetPrefix: string): string {
  let out = source;
  let idx = out.indexOf(prefix);
  while (idx !== -1) {
    const startArgs = idx + prefix.length;
    let depth = 1;
    let end = startArgs;
    const commaPositions: number[] = [];
    while (end < out.length && depth > 0) {
      const ch = out[end];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      else if (ch === ',' && depth === 1) commaPositions.push(end);
      end += 1;
    }
    if (depth === 0 && commaPositions.length >= 1) {
      const firstComma = commaPositions[0];
      const exprArg = out.slice(startArgs, firstComma).trim();
      const restArgs = out.slice(firstComma + 1, end - 1).trim();
      const escapedExpr = JSON.stringify(exprArg);
      const replacement = `${targetPrefix}${escapedExpr},${restArgs})`;
      out = out.slice(0, idx) + replacement + out.slice(end);
      idx = out.indexOf(prefix, idx + replacement.length);
    } else {
      break;
    }
  }
  return out;
}

function toMathJsVal(v: number | ComplexValue): number | MathComplex {
  if (isComplexValue(v)) return math.complex(v.re, v.im);
  return v;
}

function buildScope(ctx: CasioContextState, overrideX?: number) {
  const unit = ctx.setup.angleUnit;
  const isComplexMode = ctx.mode === 'CMPLX';

  const evalInnerExpr = (exprStr: string, xVal: number): number => {
    const subCtx: CasioContextState = {
      ...ctx,
      variables: { ...ctx.variables, X: xVal },
    };
    const res = evaluateCompOrCmplx(exprStr, subCtx);
    if (typeof res !== 'number' || !Number.isFinite(res)) {
      throw new Error('Math ERROR');
    }
    return res;
  };

  return {
    pi: Math.PI,
    e: Math.E,
    i: isComplexMode ? math.complex(0, 1) : Math.sqrt(-1),
    Ans: toMathJsVal(ctx.ans),
    PreAns: toMathJsVal(ctx.preAns),
    A: toMathJsVal(ctx.variables.A),
    B: toMathJsVal(ctx.variables.B),
    C: toMathJsVal(ctx.variables.C),
    D: toMathJsVal(ctx.variables.D),
    E: toMathJsVal(ctx.variables.E),
    F: toMathJsVal(ctx.variables.F),
    X: overrideX !== undefined ? overrideX : toMathJsVal(ctx.variables.X),
    x: overrideX !== undefined ? overrideX : toMathJsVal(ctx.variables.X),
    Y: toMathJsVal(ctx.variables.Y),
    M: toMathJsVal(ctx.variables.M),
    sin: (v: number | MathComplex) =>
      typeof v === 'number' ? Math.sin(toRadians(v, unit)) : math.sin(v),
    cos: (v: number | MathComplex) =>
      typeof v === 'number' ? Math.cos(toRadians(v, unit)) : math.cos(v),
    tan: (v: number | MathComplex) => {
      if (typeof v === 'number') {
        const rad = toRadians(v, unit);
        if (Math.abs(Math.cos(rad)) < 1e-14) throw new Error('Math ERROR');
        return Math.tan(rad);
      }
      return math.tan(v);
    },
    asin: (v: number) => {
      if (v < -1 || v > 1) throw new Error('Math ERROR');
      return fromRadians(Math.asin(v), unit);
    },
    acos: (v: number) => {
      if (v < -1 || v > 1) throw new Error('Math ERROR');
      return fromRadians(Math.acos(v), unit);
    },
    atan: (v: number) => fromRadians(Math.atan(v), unit),
    sinh: (v: number) => Math.sinh(v),
    cosh: (v: number) => Math.cosh(v),
    tanh: (v: number) => Math.tanh(v),
    asinh: (v: number) => Math.asinh(v),
    acosh: (v: number) => {
      if (v < 1) throw new Error('Math ERROR');
      return Math.acosh(v);
    },
    atanh: (v: number) => {
      if (v <= -1 || v >= 1) throw new Error('Math ERROR');
      return Math.atanh(v);
    },
    ln: (v: number | MathComplex) => {
      if (typeof v === 'number') {
        if (v <= 0) throw new Error('Math ERROR');
        return Math.log(v);
      }
      return math.log(v);
    },
    log: (v: number, base?: number) => {
      if (v <= 0) throw new Error('Math ERROR');
      if (base !== undefined) {
        if (base <= 0 || base === 1) throw new Error('Math ERROR');
        return Math.log(v) / Math.log(base);
      }
      return Math.log10(v);
    },
    logBase: (base: number, v: number) => {
      if (base <= 0 || base === 1 || v <= 0) throw new Error('Math ERROR');
      return Math.log(v) / Math.log(base);
    },
    sqrt: (v: number | MathComplex) => {
      if (typeof v === 'number') {
        if (v < 0) {
          if (isComplexMode) return math.sqrt(math.complex(v, 0));
          throw new Error('Math ERROR');
        }
        return Math.sqrt(v);
      }
      return math.sqrt(v);
    },
    cbrt: (v: number) => Math.cbrt(v),
    abs: (v: number | MathComplex) =>
      typeof v === 'number' ? Math.abs(v) : (math.abs(v) as unknown as number),
    fact: factorial,
    nPr,
    nCr,
    dms: (d: number, m = 0, sec = 0) => {
      const sign = d < 0 ? -1 : 1;
      return sign * (Math.abs(d) + Math.abs(m) / 60 + Math.abs(sec) / 3600);
    },
    polar: (r: number, theta: number) => {
      if (!isComplexMode) throw new Error('Syntax ERROR');
      const rad = toRadians(theta, unit);
      return math.complex(r * Math.cos(rad), r * Math.sin(rad));
    },
    arg: (v: number | MathComplex) => {
      const c = typeof v === 'number' ? math.complex(v, 0) : v;
      return fromRadians(Math.atan2(c.im, c.re), unit);
    },
    Conjg: (v: number | MathComplex) => {
      const c = typeof v === 'number' ? math.complex(v, 0) : v;
      return math.complex(c.re, -c.im);
    },
    Pol: (x: number, y: number) => {
      const r = Math.hypot(x, y);
      const t = fromRadians(Math.atan2(y, x), unit);
      return `r=${formatCasioNumber(r, ctx.setup)}, θ=${formatCasioNumber(t, ctx.setup)}`;
    },
    Rec: (r: number, theta: number) => {
      const rad = toRadians(theta, unit);
      const x = r * Math.cos(rad);
      const y = r * Math.sin(rad);
      return `X=${formatCasioNumber(x, ctx.setup)}, Y=${formatCasioNumber(y, ctx.setup)}`;
    },
    Rnd: (v: number) => Number(formatCasioNumber(v, ctx.setup)),
    Ran: () => Number(Math.random().toFixed(3)),
    RanInt: (a: number, b: number) => {
      const lo = Math.ceil(Math.min(a, b));
      const hi = Math.floor(Math.max(a, b));
      return Math.floor(Math.random() * (hi - lo + 1)) + lo;
    },
    conv: (val: number, code: string) => {
      const entry = METRIC_CONVERSIONS.find((c) => c.code === code);
      if (!entry) throw new Error('Syntax ERROR');
      return entry.convert(val);
    },
    numDeriv: (expr: string, x0: number) => numericalDerivative((x) => evalInnerExpr(expr, x), x0),
    numInteg: (expr: string, a: number, b: number) =>
      numericalIntegral((x) => evalInnerExpr(expr, x), a, b),
    numSum: (expr: string, start: number, end: number) =>
      numericalSummation((x) => evalInnerExpr(expr, x), start, end),
  };
}

export function evaluateCompOrCmplx(
  rawExpression: string,
  ctx: CasioContextState
): number | ComplexValue | string {
  const trimmed = rawExpression.trim();
  if (!trimmed) return 0;

  const normalized = preprocessCasioExpression(trimmed, ctx);
  const scope = buildScope(ctx);
  const result = math.evaluate(normalized, scope);

  if (typeof result === 'string') {
    return result;
  }
  if (typeof result === 'number') {
    if (!Number.isFinite(result)) throw new Error('Math ERROR');
    return cleanZero(result);
  }
  if (result && typeof result === 'object' && 're' in result && 'im' in result) {
    const re = Number(result.re);
    const im = Number(result.im);
    if (!Number.isFinite(re) || !Number.isFinite(im)) throw new Error('Math ERROR');
    if (Math.abs(im) < 1e-12) return cleanZero(re);
    if (ctx.mode !== 'CMPLX') throw new Error('Math ERROR');
    return { re: cleanZero(re), im: cleanZero(im) };
  }
  throw new Error('Syntax ERROR');
}

// 5-point stencil central numerical derivative
export function numericalDerivative(fn: (x: number) => number, x0: number): number {
  const h = Math.max(1e-5, Math.abs(x0) * 1e-5);
  const f1 = fn(x0 - 2 * h);
  const f2 = fn(x0 - h);
  const f3 = fn(x0 + h);
  const f4 = fn(x0 + 2 * h);
  const deriv = (f1 - 8 * f2 + 8 * f3 - f4) / (12 * h);
  if (!Number.isFinite(deriv)) throw new Error('Math ERROR');
  return cleanZero(deriv);
}

// Composite Simpson numerical definite integration (n=200 intervals)
export function numericalIntegral(fn: (x: number) => number, a: number, b: number): number {
  if (a === b) return 0;
  const sign = a > b ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const n = 200;
  const h = (hi - lo) / n;
  let sum = fn(lo) + fn(hi);
  for (let i = 1; i < n; i += 1) {
    const x = lo + i * h;
    sum += (i % 2 === 0 ? 2 : 4) * fn(x);
  }
  const res = sign * ((h / 3) * sum);
  if (!Number.isFinite(res)) throw new Error('Math ERROR');
  return cleanZero(res);
}

export function numericalSummation(fn: (x: number) => number, start: number, end: number): number {
  const s = Math.round(start);
  const e = Math.round(end);
  if (e < s || e - s > 10000) throw new Error('Math ERROR');
  let total = 0;
  for (let k = s; k <= e; k += 1) {
    total += fn(k);
  }
  if (!Number.isFinite(total)) throw new Error('Math ERROR');
  return cleanZero(total);
}

// SOLVE: Solve expr = 0 (or lhs = rhs -> lhs - rhs = 0) for X starting at initialGuess
export function solveEquationForX(
  rawEquation: string,
  initialGuess: number,
  ctx: CasioContextState
): { root: number; residual: number } {
  const parts = rawEquation.split('=');
  const exprStr = parts.length === 2 ? `(${parts[0]})-(${parts[1]})` : rawEquation;

  const evalF = (xVal: number): number => {
    const subCtx: CasioContextState = {
      ...ctx,
      variables: { ...ctx.variables, X: xVal },
    };
    const v = evaluateCompOrCmplx(exprStr, subCtx);
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Math ERROR');
    return v;
  };

  let x = initialGuess;
  for (let iter = 0; iter < 80; iter += 1) {
    const fx = evalF(x);
    if (Math.abs(fx) < 1e-11) {
      return { root: cleanZero(x), residual: cleanZero(fx) };
    }
    const dfx = numericalDerivative(evalF, x);
    if (Math.abs(dfx) < 1e-14) {
      x += 0.137;
      continue;
    }
    const step = fx / dfx;
    const nextX = x - step;
    if (!Number.isFinite(nextX)) throw new Error('Can’t Solve');
    x = nextX;
    if (Math.abs(step) < 1e-12) {
      const res = evalF(x);
      return { root: cleanZero(x), residual: cleanZero(res) };
    }
  }
  const finalFx = evalF(x);
  if (Math.abs(finalFx) > 1e-4) {
    throw new Error('Can’t Solve');
  }
  return { root: cleanZero(x), residual: cleanZero(finalFx) };
}

// BASE-N 32-bit signed arithmetic & logic
export function parseBaseLiteral(raw: string, base: NumberBase): number {
  const clean = raw.trim().toUpperCase().replace(/^−/, '-');
  if (!clean) return 0;
  const radix = base === 'DEC' ? 10 : base === 'HEX' ? 16 : base === 'BIN' ? 2 : 8;
  const parsed = Number.parseInt(clean, radix);
  if (Number.isNaN(parsed)) throw new Error('Syntax ERROR');
  return parsed | 0;
}

export function formatBaseValue(val32: number, base: NumberBase): string {
  const signed = val32 | 0;
  if (base === 'DEC') return String(signed);
  const unsigned = signed >>> 0;
  if (base === 'HEX') return unsigned.toString(16).toUpperCase();
  if (base === 'BIN') return unsigned.toString(2);
  return unsigned.toString(8);
}

export function evaluateBaseNExpression(raw: string, base: NumberBase): number {
  const radix = base === 'DEC' ? 10 : base === 'HEX' ? 16 : base === 'BIN' ? 2 : 8;
  let expr = raw
    .trim()
    .toUpperCase()
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\bAND\b/g, '&')
    .replace(/\bXOR\b/g, '^')
    .replace(/\bXNOR\b/g, '~^')
    .replace(/\bOR\b/g, '|')
    .replace(/\bNOT\(([^)]+)\)/g, '(~($1))')
    .replace(/\bNEG\(([^)]+)\)/g, '(-($1))');

  // Tokenize numbers in current radix and replace with decimal signed 32-bit integers
  const validDigit =
    base === 'BIN'
      ? /[01]+/g
      : base === 'OCT'
      ? /[0-7]+/g
      : base === 'DEC'
      ? /\d+/g
      : /[0-9A-F]+/g;

  // Reject invalid digits for current base before conversion
  const words = expr.match(/[0-9A-Z]+/g) ?? [];
  for (const w of words) {
    if (base === 'BIN' && !/^[01]+$/.test(w)) throw new Error('Syntax ERROR');
    if (base === 'OCT' && !/^[0-7]+$/.test(w)) throw new Error('Syntax ERROR');
    if (base === 'DEC' && !/^\d+$/.test(w)) throw new Error('Syntax ERROR');
    if (base === 'HEX' && !/^[0-9A-F]+$/.test(w)) throw new Error('Syntax ERROR');
  }

  // Handle XNOR operator a ~^ b -> ~(a ^ b)
  expr = expr.replace(/([0-9A-F]+|\([^)]+\))\s*~\^\s*([0-9A-F]+|\([^)]+\))/g, '(~(($1)^($2)))');
  expr = expr.replace(validDigit, (tok) => String(Number.parseInt(tok, radix) | 0));

  // Evaluate integer bitwise / arithmetic safely via recursive-descent parser
  const val = evalIntExpr(expr);
  return val | 0;
}

function evalIntExpr(expr: string): number {
  let pos = 0;
  const skip = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos += 1;
  };
  const parseOr = (): number => {
    let v = parseXor();
    while (true) {
      skip();
      if (expr[pos] === '|') {
        pos += 1;
        v = (v | parseXor()) | 0;
      } else break;
    }
    return v;
  };
  const parseXor = (): number => {
    let v = parseAnd();
    while (true) {
      skip();
      if (expr[pos] === '^') {
        pos += 1;
        v = (v ^ parseAnd()) | 0;
      } else break;
    }
    return v;
  };
  const parseAnd = (): number => {
    let v = parseAdd();
    while (true) {
      skip();
      if (expr[pos] === '&') {
        pos += 1;
        v = (v & parseAdd()) | 0;
      } else break;
    }
    return v;
  };
  const parseAdd = (): number => {
    let v = parseMul();
    while (true) {
      skip();
      if (expr[pos] === '+') {
        pos += 1;
        v = (v + parseMul()) | 0;
      } else if (expr[pos] === '-') {
        pos += 1;
        v = (v - parseMul()) | 0;
      } else break;
    }
    return v;
  };
  const parseMul = (): number => {
    let v = parseUnary();
    while (true) {
      skip();
      if (expr[pos] === '*') {
        pos += 1;
        v = Math.imul(v, parseUnary());
      } else if (expr[pos] === '/') {
        pos += 1;
        const d = parseUnary();
        if (d === 0) throw new Error('Math ERROR');
        v = Math.trunc(v / d) | 0;
      } else break;
    }
    return v;
  };
  const parseUnary = (): number => {
    skip();
    if (expr[pos] === '~') {
      pos += 1;
      return ~parseUnary() | 0;
    }
    if (expr[pos] === '-') {
      pos += 1;
      return -parseUnary() | 0;
    }
    if (expr[pos] === '+') {
      pos += 1;
      return parseUnary();
    }
    if (expr[pos] === '(') {
      pos += 1;
      const inner = parseOr();
      skip();
      if (expr[pos] !== ')') throw new Error('Syntax ERROR');
      pos += 1;
      return inner;
    }
    const start = pos;
    while (pos < expr.length && /\d/.test(expr[pos])) pos += 1;
    if (pos === start) throw new Error('Syntax ERROR');
    return Number(expr.slice(start, pos)) | 0;
  };

  const res = parseOr();
  skip();
  if (pos !== expr.length) throw new Error('Syntax ERROR');
  return res;
}

// EQN Mode Solvers
export function solveLinear2x2(
  a1: number,
  b1: number,
  c1: number,
  a2: number,
  b2: number,
  c2: number
): { x: number; y: number } {
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-13) throw new Error('No / Infinite Solutions');
  return {
    x: cleanZero((c1 * b2 - c2 * b1) / det),
    y: cleanZero((a1 * c2 - a2 * c1) / det),
  };
}

export function solveLinear3x3(rows: [number, number, number, number][]): {
  x: number;
  y: number;
  z: number;
} {
  const A = rows.map((r) => [r[0], r[1], r[2]]);
  const b = rows.map((r) => r[3]);
  const detA = det3x3(A);
  if (Math.abs(detA) < 1e-13) throw new Error('No / Infinite Solutions');

  const replaceCol = (col: number) =>
    A.map((row, rIdx) => row.map((val, cIdx) => (cIdx === col ? b[rIdx] : val)));

  return {
    x: cleanZero(det3x3(replaceCol(0)) / detA),
    y: cleanZero(det3x3(replaceCol(1)) / detA),
    z: cleanZero(det3x3(replaceCol(2)) / detA),
  };
}

export function solveQuadratic(
  a: number,
  b: number,
  c: number
): {
  x1: number | ComplexValue;
  x2: number | ComplexValue;
  vertexX: number;
  vertexY: number;
  extremum: 'Min' | 'Max';
} {
  if (Math.abs(a) < 1e-13) throw new Error('Math ERROR');
  const disc = b * b - 4 * a * c;
  const vertexX = cleanZero(-b / (2 * a));
  const vertexY = cleanZero(a * vertexX * vertexX + b * vertexX + c);
  const extremum = a > 0 ? 'Min' : 'Max';

  if (disc >= 0) {
    const s = Math.sqrt(disc);
    return {
      x1: cleanZero((-b + s) / (2 * a)),
      x2: cleanZero((-b - s) / (2 * a)),
      vertexX,
      vertexY,
      extremum,
    };
  }
  const real = cleanZero(-b / (2 * a));
  const imag = cleanZero(Math.sqrt(-disc) / (2 * a));
  return {
    x1: { re: real, im: imag },
    x2: { re: real, im: -imag },
    vertexX,
    vertexY,
    extremum,
  };
}

export function solveCubic(
  a: number,
  b: number,
  c: number,
  d: number
): [number | ComplexValue, number | ComplexValue, number | ComplexValue] {
  if (Math.abs(a) < 1e-13) throw new Error('Math ERROR');
  const p = (3 * a * c - b * b) / (3 * a * a);
  const q = (2 * b * b * b - 9 * a * b * c + 27 * a * a * d) / (27 * a * a * a);
  const shift = -b / (3 * a);
  const disc = (q * q) / 4 + (p * p * p) / 27;

  if (Math.abs(disc) < 1e-12 && Math.abs(p) < 1e-12) {
    const r = cleanZero(shift);
    return [r, r, r];
  }

  if (disc > 1e-12) {
    const sqrtD = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sqrtD);
    const v = Math.cbrt(-q / 2 - sqrtD);
    const x1 = cleanZero(u + v + shift);
    const re = cleanZero(-(u + v) / 2 + shift);
    const im = cleanZero((Math.sqrt(3) / 2) * (u - v));
    return [x1, { re, im }, { re, im: -im }];
  }

  // Three real roots (casus irreducibilis via trigonometric formula)
  const r = Math.sqrt(Math.max(0, -(p * p * p) / 27));
  const phi = Math.acos(Math.max(-1, Math.min(1, -q / (2 * (r || 1)))));
  const k = 2 * Math.cbrt(r);
  return [
    cleanZero(k * Math.cos(phi / 3) + shift),
    cleanZero(k * Math.cos((phi + 2 * Math.PI) / 3) + shift),
    cleanZero(k * Math.cos((phi + 4 * Math.PI) / 3) + shift),
  ];
}

// STAT Mode Calculations
export interface StatSummary {
  n: number;
  meanX: number;
  sumX: number;
  sumX2: number;
  popStdX: number;
  sampleStdX: number;
  minX: number;
  maxX: number;
  meanY?: number;
  sumY?: number;
  sumY2?: number;
  sumXY?: number;
  popStdY?: number;
  sampleStdY?: number;
  minY?: number;
  maxY?: number;
  regA?: number;
  regB?: number;
  regC?: number;
  regR?: number;
}

export function computeStatistics(rows: StatRow[], statMode: StatSubMode): StatSummary {
  if (rows.length === 0) throw new Error('Data Empty');
  let n = 0;
  let sumX = 0;
  let sumX2 = 0;
  let sumY = 0;
  let sumY2 = 0;
  let sumXY = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const r of rows) {
    const f = Math.max(0, r.freq);
    if (f === 0) continue;
    n += f;
    sumX += r.x * f;
    sumX2 += r.x * r.x * f;
    sumY += r.y * f;
    sumY2 += r.y * r.y * f;
    sumXY += r.x * r.y * f;
    if (r.x < minX) minX = r.x;
    if (r.x > maxX) maxX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.y > maxY) maxY = r.y;
  }

  if (n === 0) throw new Error('Math ERROR');
  const meanX = sumX / n;
  const ssX = Math.max(0, sumX2 - n * meanX * meanX);
  const popStdX = Math.sqrt(ssX / n);
  const sampleStdX = n > 1 ? Math.sqrt(ssX / (n - 1)) : 0;

  const baseSummary: StatSummary = {
    n,
    meanX: cleanZero(meanX),
    sumX: cleanZero(sumX),
    sumX2: cleanZero(sumX2),
    popStdX: cleanZero(popStdX),
    sampleStdX: cleanZero(sampleStdX),
    minX,
    maxX,
  };

  if (statMode === '1-VAR') return baseSummary;

  const meanY = sumY / n;
  const ssY = Math.max(0, sumY2 - n * meanY * meanY);
  const popStdY = Math.sqrt(ssY / n);
  const sampleStdY = n > 1 ? Math.sqrt(ssY / (n - 1)) : 0;

  baseSummary.meanY = cleanZero(meanY);
  baseSummary.sumY = cleanZero(sumY);
  baseSummary.sumY2 = cleanZero(sumY2);
  baseSummary.sumXY = cleanZero(sumXY);
  baseSummary.popStdY = cleanZero(popStdY);
  baseSummary.sampleStdY = cleanZero(sampleStdY);
  baseSummary.minY = minY;
  baseSummary.maxY = maxY;

  // Regression fit based on statMode
  if (statMode === '_+CX2') {
    const quad = fitQuadraticRegression(rows);
    baseSummary.regA = quad.a;
    baseSummary.regB = quad.b;
    baseSummary.regC = quad.c;
    return baseSummary;
  }

  const transformed: Array<{ x: number; y: number; f: number }> = rows.map((r) => {
    const f = Math.max(0, r.freq);
    if (statMode === 'lnX') {
      if (r.x <= 0) throw new Error('Math ERROR');
      return { x: Math.log(r.x), y: r.y, f };
    }
    if (statMode === 'e^X') {
      if (r.y <= 0) throw new Error('Math ERROR');
      return { x: r.x, y: Math.log(r.y), f };
    }
    if (statMode === 'A·B^X') {
      if (r.y <= 0) throw new Error('Math ERROR');
      return { x: r.x, y: Math.log(r.y), f };
    }
    if (statMode === 'A·X^B') {
      if (r.x <= 0 || r.y <= 0) throw new Error('Math ERROR');
      return { x: Math.log(r.x), y: Math.log(r.y), f };
    }
    if (statMode === '1/X') {
      if (r.x === 0) throw new Error('Math ERROR');
      return { x: 1 / r.x, y: r.y, f };
    }
    return { x: r.x, y: r.y, f };
  });

  const lin = fitLinearPairs(transformed);
  if (statMode === 'e^X' || statMode === 'A·X^B') {
    baseSummary.regA = cleanZero(Math.exp(lin.a));
    baseSummary.regB = cleanZero(lin.b);
  } else if (statMode === 'A·B^X') {
    baseSummary.regA = cleanZero(Math.exp(lin.a));
    baseSummary.regB = cleanZero(Math.exp(lin.b));
  } else {
    baseSummary.regA = lin.a;
    baseSummary.regB = lin.b;
  }
  baseSummary.regR = lin.r;
  return baseSummary;
}

function fitLinearPairs(pairs: Array<{ x: number; y: number; f: number }>): {
  a: number;
  b: number;
  r: number;
} {
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of pairs) {
    n += p.f;
    sx += p.x * p.f;
    sy += p.y * p.f;
    sxx += p.x * p.x * p.f;
    syy += p.y * p.y * p.f;
    sxy += p.x * p.y * p.f;
  }
  const sxxC = n * sxx - sx * sx;
  const syyC = n * syy - sy * sy;
  const sxyC = n * sxy - sx * sy;
  if (Math.abs(sxxC) < 1e-14) throw new Error('Math ERROR');
  const b = sxyC / sxxC;
  const a = (sy - b * sx) / n;
  const denom = Math.sqrt(Math.max(0, sxxC * syyC));
  const r = denom > 1e-14 ? sxyC / denom : 0;
  return { a: cleanZero(a), b: cleanZero(b), r: cleanZero(r) };
}

function fitQuadraticRegression(rows: StatRow[]): { a: number; b: number; c: number } {
  let n = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  let sy = 0;
  let sxy = 0;
  let sx2y = 0;
  for (const r of rows) {
    const f = Math.max(0, r.freq);
    n += f;
    const x2 = r.x * r.x;
    s1 += r.x * f;
    s2 += x2 * f;
    s3 += x2 * r.x * f;
    s4 += x2 * x2 * f;
    sy += r.y * f;
    sxy += r.x * r.y * f;
    sx2y += x2 * r.y * f;
  }
  const sol = solveLinear3x3([
    [n, s1, s2, sy],
    [s1, s2, s3, sxy],
    [s2, s3, s4, sx2y],
  ]);
  return { a: sol.x, b: sol.y, c: sol.z };
}

// Normal distribution P(t), Q(t), R(t) (Casio STAT Distr menu)
export function standardNormalCdf(t: number): number {
  const z = Math.abs(t) / Math.SQRT2;
  // Abramowitz & Stegun erf approximation (max error 1.5e-7)
  const k = 1 / (1 + 0.3275911 * z);
  const poly =
    k *
    (0.254829592 +
      k * (-0.284496736 + k * (1.421413741 + k * (-1.453152027 + k * 1.061405429))));
  const erf = 1 - poly * Math.exp(-z * z);
  return t >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

// MATRIX Operations (up to 3x3)
export function det3x3(m: number[][]): number {
  const r = m.length;
  const c = m[0]?.length ?? 0;
  if (r !== c) throw new Error('Dim ERROR');
  if (r === 1) return m[0][0];
  if (r === 2) return cleanZero(m[0][0] * m[1][1] - m[0][1] * m[1][0]);
  if (r === 3) {
    return cleanZero(
      m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
        m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
        m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
    );
  }
  throw new Error('Dim ERROR');
}

export function transposeMatrix(m: number[][]): number[][] {
  const rows = m.length;
  const cols = m[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, j) => Array.from({ length: rows }, (__, i) => m[i][j]));
}

export function inverseMatrix(m: number[][]): number[][] {
  const n = m.length;
  if (n !== (m[0]?.length ?? 0)) throw new Error('Dim ERROR');
  const d = det3x3(m);
  if (Math.abs(d) < 1e-13) throw new Error('Math ERROR');
  if (n === 1) return [[cleanZero(1 / m[0][0])]];
  if (n === 2) {
    return [
      [cleanZero(m[1][1] / d), cleanZero(-m[0][1] / d)],
      [cleanZero(-m[1][0] / d), cleanZero(m[0][0] / d)],
    ];
  }
  const cof: number[][] = Array.from({ length: 3 }, () => [0, 0, 0]);
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      const minor: number[][] = [];
      for (let r = 0; r < 3; r += 1) {
        if (r === i) continue;
        const row: number[] = [];
        for (let c = 0; c < 3; c += 1) {
          if (c !== j) row.push(m[r][c]);
        }
        minor.push(row);
      }
      const sign = (i + j) % 2 === 0 ? 1 : -1;
      cof[j][i] = cleanZero((sign * det3x3(minor)) / d);
    }
  }
  return cof;
}

export function evaluateMatrixExpression(
  raw: string,
  matrices: Record<MatrixName, number[][]>
): number | number[][] {
  const trimmed = raw.trim();
  const scope: Record<string, unknown> = {
    MatA: math.matrix(matrices.MatA),
    MatB: math.matrix(matrices.MatB),
    MatC: math.matrix(matrices.MatC),
    MatAns: math.matrix(matrices.MatAns),
    Det: (m: unknown) => {
      const arr = toArr2D(m);
      return det3x3(arr);
    },
    Trn: (m: unknown) => math.matrix(transposeMatrix(toArr2D(m))),
    Inv: (m: unknown) => math.matrix(inverseMatrix(toArr2D(m))),
  };
  const norm = trimmed
    .replace(/×/g, '*')
    .replace(/−/g, '-')
    .replace(/\b(MatA|MatB|MatC|MatAns)⁻¹/g, 'Inv($1)')
    .replace(/\b(MatA|MatB|MatC|MatAns)²/g, '($1*$1)')
    .replace(/\b(MatA|MatB|MatC|MatAns)³/g, '($1*$1*$1)');
  try {
    const res = math.evaluate(norm, scope);
    if (typeof res === 'number') return cleanZero(res);
    return toArr2D(res).map((row) => row.map(cleanZero));
  } catch {
    throw new Error('Dim / Math ERROR');
  }
}

function toArr2D(m: unknown): number[][] {
  if (Array.isArray(m)) return m as number[][];
  if (m && typeof m === 'object' && 'toArray' in m && typeof (m as { toArray: () => unknown }).toArray === 'function') {
    const arr = (m as { toArray: () => unknown }).toArray();
    if (Array.isArray(arr)) return arr as number[][];
  }
  throw new Error('Dim ERROR');
}

// VECTOR Operations (2D / 3D)
export function dotVector(a: number[], b: number[]): number {
  if (a.length !== b.length) throw new Error('Dim ERROR');
  return cleanZero(a.reduce((acc, v, i) => acc + v * b[i], 0));
}

export function crossVector(a: number[], b: number[]): number[] {
  const a3 = [a[0] ?? 0, a[1] ?? 0, a[2] ?? 0];
  const b3 = [b[0] ?? 0, b[1] ?? 0, b[2] ?? 0];
  if (a.length !== b.length) throw new Error('Dim ERROR');
  return [
    cleanZero(a3[1] * b3[2] - a3[2] * b3[1]),
    cleanZero(a3[2] * b3[0] - a3[0] * b3[2]),
    cleanZero(a3[0] * b3[1] - a3[1] * b3[0]),
  ];
}

export function magnitudeVector(a: number[]): number {
  return cleanZero(Math.hypot(...a));
}

export function evaluateVectorExpression(
  raw: string,
  vectors: Record<VectorName, number[]>
): number | number[] {
  const trimmed = raw.trim();
  // Support Dot(VctA, VctB), Abs(VctA), VctA × VctB (cross), VctA · VctB (dot), +, -, scalar *
  const norm = trimmed
    .replace(/−/g, '-')
    .replace(/\bAbs\((Vct[ABC]|VctAns)\)/gi, 'absV($1)')
    .replace(/(Vct[ABC]|VctAns)\s*•\s*(Vct[ABC]|VctAns)/g, 'Dot($1,$2)')
    .replace(/(Vct[ABC]|VctAns)\s*×\s*(Vct[ABC]|VctAns)/g, 'Cross($1,$2)');

  const scope: Record<string, unknown> = {
    VctA: vectors.VctA,
    VctB: vectors.VctB,
    VctC: vectors.VctC,
    VctAns: vectors.VctAns,
    Dot: (a: unknown, b: unknown) => dotVector(toVecArr(a), toVecArr(b)),
    Cross: (a: unknown, b: unknown) => crossVector(toVecArr(a), toVecArr(b)),
    absV: (a: unknown) => magnitudeVector(toVecArr(a)),
  };

  try {
    const res = math.evaluate(norm, scope);
    if (typeof res === 'number') return cleanZero(res);
    return toVecArr(res).map(cleanZero);
  } catch {
    throw new Error('Dim / Math ERROR');
  }
}

function toVecArr(v: unknown): number[] {
  if (Array.isArray(v)) return v.map(Number);
  if (v && typeof v === 'object' && 'toArray' in v && typeof (v as { toArray: () => unknown }).toArray === 'function') {
    const arr = (v as { toArray: () => unknown }).toArray();
    if (Array.isArray(arr)) return arr.map(Number);
  }
  throw new Error('Dim ERROR');
}

// TABLE Mode
export interface TableRow {
  x: number;
  fx: number | string;
  gx?: number | string;
}

export function generateFunctionTable(params: {
  fxExpr: string;
  gxExpr?: string;
  start: number;
  end: number;
  step: number;
  ctx: CasioContextState;
}): TableRow[] {
  const { fxExpr, gxExpr, start, end, step, ctx } = params;
  if (!fxExpr.trim() || step === 0) throw new Error('Syntax ERROR');
  if ((end > start && step < 0) || (end < start && step > 0)) throw new Error('Range ERROR');
  const count = Math.floor((end - start) / step) + 1;
  if (count > 50 || count < 1) throw new Error('Insufficient MEM');

  const rows: TableRow[] = [];
  for (let i = 0; i < count; i += 1) {
    const x = cleanZero(start + i * step);
    const subCtx: CasioContextState = { ...ctx, variables: { ...ctx.variables, X: x } };
    let fxVal: number | string = 'Error';
    try {
      const r = evaluateCompOrCmplx(fxExpr, subCtx);
      fxVal = typeof r === 'number' ? r : 'Error';
    } catch {
      fxVal = 'Error';
    }
    let gxVal: number | string | undefined;
    if (gxExpr && gxExpr.trim()) {
      try {
        const r = evaluateCompOrCmplx(gxExpr, subCtx);
        gxVal = typeof r === 'number' ? r : 'Error';
      } catch {
        gxVal = 'Error';
      }
    }
    rows.push({ x, fx: fxVal, gx: gxVal });
  }
  return rows;
}
