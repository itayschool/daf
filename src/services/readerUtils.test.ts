import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPageSpreads,
  computeReadingPercent,
  estimateReadingMinutes,
  filterAnnotationRecords,
  findSpreadIndexForPage,
  formatQuoteCitation,
  formatTimerSeconds,
  normalizeRotation,
  resolveEffectiveLayoutMode,
  segmentBionicWord,
  stepRotation,
} from './readerUtils.ts';
import type { AnnotationRecord } from '../types/library.ts';

test('normalizeRotation and stepRotation wrap cleanly across 0/90/180/270', () => {
  assert.equal(normalizeRotation(0), 0);
  assert.equal(normalizeRotation(360), 0);
  assert.equal(normalizeRotation(-90), 270);
  assert.equal(normalizeRotation(450), 90);
  assert.equal(stepRotation(270, 90), 0);
  assert.equal(stepRotation(0, -90), 270);
});

test('buildPageSpreads handles continuous, single, and spread modes with optional cover page', () => {
  assert.deepEqual(buildPageSpreads(0, 'spread', true), []);
  assert.deepEqual(buildPageSpreads(3, 'single'), [
    { pages: [1], anchorPage: 1 },
    { pages: [2], anchorPage: 2 },
    { pages: [3], anchorPage: 3 },
  ]);
  assert.deepEqual(buildPageSpreads(5, 'spread', true), [
    { pages: [1], anchorPage: 1 },
    { pages: [2, 3], anchorPage: 2 },
    { pages: [4, 5], anchorPage: 4 },
  ]);
  assert.deepEqual(buildPageSpreads(5, 'spread', false), [
    { pages: [1, 2], anchorPage: 1 },
    { pages: [3, 4], anchorPage: 3 },
    { pages: [5], anchorPage: 5 },
  ]);
});

test('findSpreadIndexForPage locates the correct spread', () => {
  const spreads = buildPageSpreads(6, 'spread', true);
  assert.equal(findSpreadIndexForPage(spreads, 1), 0);
  assert.equal(findSpreadIndexForPage(spreads, 3), 1);
  assert.equal(findSpreadIndexForPage(spreads, 6), 3);
  assert.equal(findSpreadIndexForPage(spreads, 99), 3);
  assert.equal(findSpreadIndexForPage([], 1), -1);
});

test('resolveEffectiveLayoutMode falls back from spread to single on narrow screens', () => {
  assert.equal(resolveEffectiveLayoutMode('spread', 640), 'single');
  assert.equal(resolveEffectiveLayoutMode('spread', 1200), 'spread');
  assert.equal(resolveEffectiveLayoutMode('continuous', 390), 'continuous');
});

test('estimateReadingMinutes and computeReadingPercent behave accurately', () => {
  assert.equal(estimateReadingMinutes(10, 10), 0);
  assert.equal(estimateReadingMinutes(1, 11, 2), 20);
  assert.equal(computeReadingPercent(1, 10), 10);
  assert.equal(computeReadingPercent(5, 10), 50);
  assert.equal(computeReadingPercent(1, 1), 100);
  assert.equal(computeReadingPercent(1, 0), 0);
});

test('formatTimerSeconds formats mm:ss and h:mm:ss cleanly', () => {
  assert.equal(formatTimerSeconds(0), '00:00');
  assert.equal(formatTimerSeconds(65), '01:05');
  assert.equal(formatTimerSeconds(3665), '1:01:05');
});

test('segmentBionicWord splits Latin and Hebrew words cleanly', () => {
  assert.deepEqual(segmentBionicWord('reading'), { lead: 'rea', tail: 'ding' });
  assert.deepEqual(segmentBionicWord('מתמטיקה,'), { lead: 'מתמ', tail: 'טיקה,' });
  assert.deepEqual(segmentBionicWord('(a)'), { lead: '(a', tail: ')' });
  assert.deepEqual(segmentBionicWord('—'), { lead: '', tail: '—' });
});

test('filterAnnotationRecords filters by kind, color, and search query', () => {
  const records: AnnotationRecord[] = [
    {
      id: 1,
      bookId: 1,
      page: 3,
      type: 'highlight',
      color: 'amber',
      text: 'Pythagorean theorem',
      note: 'Check proof on p.4',
      rects: [],
      createdAt: 100,
      updatedAt: 100,
    },
    {
      id: 2,
      bookId: 1,
      page: 1,
      type: 'highlight',
      color: 'mint',
      text: 'Quadratic formula',
      note: '',
      rects: [],
      createdAt: 200,
      updatedAt: 200,
    },
    {
      id: 3,
      bookId: 1,
      page: 2,
      type: 'bookmark',
      color: 'amber',
      text: 'Important theorem',
      note: '',
      rects: [],
      createdAt: 150,
      updatedAt: 150,
    },
  ];

  const all = filterAnnotationRecords(records, { query: '', kind: 'all', color: null });
  assert.deepEqual(all.map((e) => e.id), [2, 3, 1]);

  const notesOnly = filterAnnotationRecords(records, { query: '', kind: 'notes', color: null });
  assert.deepEqual(notesOnly.map((e) => e.id), [1]);

  const mintOnly = filterAnnotationRecords(records, { query: '', kind: 'all', color: 'mint' });
  assert.deepEqual(mintOnly.map((e) => e.id), [2]);

  const queryMatch = filterAnnotationRecords(records, { query: 'theorem', kind: 'all', color: null });
  assert.deepEqual(queryMatch.map((e) => e.id), [3, 1]);
});

test('formatQuoteCitation emits clean Zotero-style citation in Hebrew and English', () => {
  const en = formatQuoteCitation({
    bookTitle: 'Linear Algebra',
    pageNumber: 42,
    selectedText: 'Matrix multiplication is associative.',
    note: 'Key lemma',
    language: 'en',
  });
  assert.equal(en, '> Matrix multiplication is associative.\n\nKey lemma\n— Linear Algebra, p. 42');

  const he = formatQuoteCitation({
    bookTitle: 'אנליזה מתמטית',
    pageNumber: 7,
    selectedText: 'כל סדרה חסומה',
    language: 'he',
  });
  assert.equal(he, '> כל סדרה חסומה\n— אנליזה מתמטית, עמ׳ 7');
});

