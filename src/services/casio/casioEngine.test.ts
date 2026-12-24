import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStatistics,
  createInitialCasioContext,
  det3x3,
  dotVector,
  crossVector,
  magnitudeVector,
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
  inverseMatrix,
  isComplexValue,
  numericalDerivative,
  numericalIntegral,
  numericalSummation,
  parseBaseLiteral,
  solveCubic,
  solveEquationForX,
  solveLinear2x2,
  solveLinear3x3,
  solveQuadratic,
  standardNormalCdf,
  toFractionRepresentation,
  transposeMatrix,
} from './casioEngine';

test('COMP basic arithmetic, trig units Deg/Rad/Gra, combinatorics, constants & conversions', () => {
  const ctx = createInitialCasioContext();

  // Deg trig
  assert.equal(Number(evaluateCompOrCmplx('sin(30)', ctx)), 0.5);
  assert.ok(Math.abs(Number(evaluateCompOrCmplx('cos(60)', ctx)) - 0.5) < 1e-12);
  assert.equal(Number(evaluateCompOrCmplx('sin⁻¹(0.5)', ctx)), 30);

  // Rad trig
  const radCtx = { ...ctx, setup: { ...ctx.setup, angleUnit: 'Rad' as const } };
  assert.ok(Math.abs(Number(evaluateCompOrCmplx('sin(π/6)', radCtx)) - 0.5) < 1e-12);

  // Gra trig (100 gon = 90 deg)
  const graCtx = { ...ctx, setup: { ...ctx.setup, angleUnit: 'Gra' as const } };
  assert.ok(Math.abs(Number(evaluateCompOrCmplx('sin(100)', graCtx)) - 1) < 1e-12);

  // Combinatorics & factorial & % & log_b
  assert.equal(evaluateCompOrCmplx('5!', ctx), 120);
  assert.equal(evaluateCompOrCmplx('5P2', ctx), 20);
  assert.equal(evaluateCompOrCmplx('5C2', ctx), 10);
  assert.equal(evaluateCompOrCmplx('200*15%', ctx), 30);
  assert.equal(evaluateCompOrCmplx('log_2(8)', ctx), 3);

  // Constants (01 = mp, 28 = c0) and metric conversions (01 = in->cm)
  const cSpeed = Number(evaluateCompOrCmplx('Const28', ctx));
  assert.equal(cSpeed, 299792458);
  const cm = Number(evaluateCompOrCmplx('10▸Conv01', ctx));
  assert.ok(Math.abs(cm - 25.4) < 1e-9);

  // DMS literal
  assert.equal(evaluateCompOrCmplx('30°30′0″', ctx), 30.5);
  assert.equal(formatDms(30.5), '30°30′0″');
  assert.equal(formatEngineering(12345), '12.345×10^(3)');
});

test('S<=>D exact fraction, surd, and pi representations', () => {
  assert.equal(toFractionRepresentation(0.75, 'd/c'), '3⁄4');
  assert.equal(toFractionRepresentation(1.75, 'ab/c'), '1⌟3⌟4');
  assert.equal(toFractionRepresentation(Math.SQRT2 / 2, 'd/c'), '√2/2');
  assert.equal(toFractionRepresentation((2 * Math.PI) / 3, 'd/c'), '2π/3');
});

test('Calculus numerical derivative, integral, summation and SOLVE', () => {
  const ctx = createInitialCasioContext();
  // d/dx(x^3, 2) = 12
  const d = numericalDerivative((x) => x ** 3, 2);
  assert.ok(Math.abs(d - 12) < 1e-6);
  const dExpr = Number(evaluateCompOrCmplx('d/dx(X^3, 2)', ctx));
  assert.ok(Math.abs(dExpr - 12) < 1e-6);

  // int_0^pi sin(x) dx = 2
  const radCtx = { ...ctx, setup: { ...ctx.setup, angleUnit: 'Rad' as const } };
  const area = numericalIntegral((x) => Math.sin(x), 0, Math.PI);
  assert.ok(Math.abs(area - 2) < 1e-6);
  const areaExpr = Number(evaluateCompOrCmplx('∫(sin(X), 0, π)', radCtx));
  assert.ok(Math.abs(areaExpr - 2) < 1e-6);

  // sum_{k=1}^{10} k = 55
  const sum = numericalSummation((k) => k, 1, 10);
  assert.equal(sum, 55);
  assert.equal(evaluateCompOrCmplx('∑(X, 1, 10)', ctx), 55);

  // SOLVE: 2*X + 3 = 11 -> X = 4
  const solved = solveEquationForX('2*X+3=11', 0, ctx);
  assert.ok(Math.abs(solved.root - 4) < 1e-9);
});

test('CMPLX arithmetic, polar r∠θ, arg and Conjg', () => {
  const ctx = createInitialCasioContext();
  ctx.mode = 'CMPLX';

  const prod = evaluateCompOrCmplx('(3+4i)*(1-2i)', ctx);
  assert.ok(isComplexValue(prod));
  assert.equal(prod.re, 11);
  assert.equal(prod.im, -2);

  const polar = evaluateCompOrCmplx('2∠60', ctx);
  assert.ok(isComplexValue(polar));
  assert.ok(Math.abs(polar.re - 1) < 1e-10);
  assert.ok(Math.abs(polar.im - Math.sqrt(3)) < 1e-10);

  ctx.setup.complexStyle = 'r∠θ';
  assert.equal(formatComplexCasio({ re: 3, im: 4 }, { ...ctx.setup, complexStyle: 'a+bi' }), '3+4i');
  assert.ok(formatComplexCasio(polar, ctx.setup).startsWith('2∠60'));

  assert.equal(evaluateCompOrCmplx('arg(1+i)', ctx), 45);
  const conj = evaluateCompOrCmplx('Conjg(5-7i)', ctx);
  assert.ok(isComplexValue(conj) && conj.re === 5 && conj.im === 7);

  // Complex square root in COMP mode throws Math ERROR, works in CMPLX
  const compCtx = createInitialCasioContext();
  assert.throws(() => evaluateCompOrCmplx('√(-9)', compCtx), /Math ERROR/);
  const cSqrt = evaluateCompOrCmplx('√(-9)', ctx);
  assert.ok(isComplexValue(cSqrt) && cSqrt.re === 0 && cSqrt.im === 3);
});

test('BASE-N 32-bit DEC/HEX/BIN/OCT arithmetic & bitwise operations', () => {
  assert.equal(parseBaseLiteral('FF', 'HEX'), 255);
  assert.equal(formatBaseValue(255, 'BIN'), '11111111');
  assert.equal(formatBaseValue(255, 'OCT'), '377');
  assert.equal(evaluateBaseNExpression('FF and 0F', 'HEX'), 15);
  assert.equal(evaluateBaseNExpression('1010 or 0101', 'BIN'), 15);
  assert.equal(evaluateBaseNExpression('1010 xor 1100', 'BIN'), 6);
  assert.equal(evaluateBaseNExpression('Not(0)', 'DEC'), -1);
  assert.equal(evaluateBaseNExpression('Neg(5)', 'DEC'), -5);
  assert.throws(() => evaluateBaseNExpression('12', 'BIN'), /Syntax ERROR/);
});

test('EQN solvers: 2x2, 3x3, quadratic (real & complex) and cubic', () => {
  const s2 = solveLinear2x2(2, 1, 5, 1, -1, 1);
  assert.equal(s2.x, 2);
  assert.equal(s2.y, 1);

  const s3 = solveLinear3x3([
    [1, 1, 1, 6],
    [0, 2, 5, -4],
    [2, 5, -1, 27],
  ]);
  assert.ok(Math.abs(s3.x - 5) < 1e-9);
  assert.ok(Math.abs(s3.y - 3) < 1e-9);
  assert.ok(Math.abs(s3.z - -2) < 1e-9);

  const qReal = solveQuadratic(1, -5, 6);
  assert.equal(qReal.x1, 3);
  assert.equal(qReal.x2, 2);
  assert.equal(qReal.extremum, 'Min');

  const qComplex = solveQuadratic(1, 0, 4);
  assert.ok(isComplexValue(qComplex.x1) && qComplex.x1.re === 0 && qComplex.x1.im === 2);

  // (x-1)(x-2)(x-3) = x^3 - 6x^2 + 11x - 6
  const roots = solveCubic(1, -6, 11, -6).map((r) => Number(r)).sort((a, b) => a - b);
  assert.ok(Math.abs(roots[0] - 1) < 1e-8);
  assert.ok(Math.abs(roots[1] - 2) < 1e-8);
  assert.ok(Math.abs(roots[2] - 3) < 1e-8);
});

test('MATRIX 3x3 Det, Trn, Inv and multiplication', () => {
  const m = [
    [1, 2, 3],
    [0, 1, 4],
    [5, 6, 0],
  ];
  assert.equal(det3x3(m), 1);
  assert.deepEqual(transposeMatrix([[1, 2], [3, 4]]), [[1, 3], [2, 4]]);
  const inv = inverseMatrix(m);
  assert.deepEqual(inv, [
    [-24, 18, 5],
    [20, -15, -4],
    [-5, 4, 1],
  ]);

  const ctx = createInitialCasioContext();
  ctx.matrices.MatA = [[1, 2], [3, 4]];
  ctx.matrices.MatB = [[2, 0], [1, 2]];
  const mul = evaluateMatrixExpression('MatA×MatB', ctx.matrices);
  assert.deepEqual(mul, [[4, 4], [10, 8]]);
  assert.equal(evaluateMatrixExpression('Det(MatA)', ctx.matrices), -2);
});

test('VECTOR Dot, Cross and Magnitude', () => {
  assert.equal(dotVector([1, 2, 3], [4, -5, 6]), 12);
  assert.deepEqual(crossVector([1, 0, 0], [0, 1, 0]), [0, 0, 1]);
  assert.equal(magnitudeVector([3, 4, 0]), 5);

  const ctx = createInitialCasioContext();
  ctx.vectors.VctA = [1, 2, 3];
  ctx.vectors.VctB = [4, 5, 6];
  assert.equal(evaluateVectorExpression('VctA • VctB', ctx.vectors), 32);
  assert.deepEqual(evaluateVectorExpression('VctA × VctB', ctx.vectors), [-3, 6, -3]);
  assert.ok(Math.abs(Number(evaluateVectorExpression('Abs(VctA)', ctx.vectors)) - Math.sqrt(14)) < 1e-9);
});

test('STAT 1-VAR, regressions, Normal CDF and TABLE', () => {
  const s1 = computeStatistics(
    [
      { x: 2, y: 0, freq: 1 },
      { x: 4, y: 0, freq: 1 },
      { x: 6, y: 0, freq: 1 },
    ],
    '1-VAR'
  );
  assert.equal(s1.n, 3);
  assert.equal(s1.meanX, 4);
  assert.equal(s1.sampleStdX, 2);

  // Linear y = 1 + 2x
  const lin = computeStatistics(
    [
      { x: 1, y: 3, freq: 1 },
      { x: 2, y: 5, freq: 1 },
      { x: 3, y: 7, freq: 1 },
    ],
    'A+BX'
  );
  assert.ok(Math.abs((lin.regA ?? 0) - 1) < 1e-9);
  assert.ok(Math.abs((lin.regB ?? 0) - 2) < 1e-9);
  assert.ok(Math.abs((lin.regR ?? 0) - 1) < 1e-9);

  // Quadratic y = 1 + 2x + 3x^2
  const quad = computeStatistics(
    [
      { x: 0, y: 1, freq: 1 },
      { x: 1, y: 6, freq: 1 },
      { x: 2, y: 17, freq: 1 },
    ],
    '_+CX2'
  );
  assert.ok(Math.abs((quad.regA ?? 0) - 1) < 1e-9);
  assert.ok(Math.abs((quad.regB ?? 0) - 2) < 1e-9);
  assert.ok(Math.abs((quad.regC ?? 0) - 3) < 1e-9);

  // Normal CDF P(0) = 0.5
  assert.ok(Math.abs(standardNormalCdf(0) - 0.5) < 1e-6);

  // TABLE
  const ctx = createInitialCasioContext();
  const table = generateFunctionTable({
    fxExpr: 'X^2',
    gxExpr: '2X+1',
    start: 1,
    end: 3,
    step: 1,
    ctx,
  });
  assert.equal(table.length, 3);
  assert.deepEqual(table[2], { x: 3, fx: 9, gx: 7 });

  assert.equal(formatCasioNumber(12.345, { ...ctx.setup, numberFormat: 'Fix', fixDigits: 2 }), '12.35');
});
