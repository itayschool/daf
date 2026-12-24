import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME_PRESETS, resolveThemeId } from '../data/themes';
import {
  BUILTIN_BUTTON_CATALOG,
  getCustomButtonsForZone,
  resolveBuiltinButton,
} from '../data/buttonCatalog';
import type { BookMeta, CustomButtonDef } from '../types/library';
import {
  matchesShortcutEvent,
  normalizeShortcutString,
  sanitizeSvgMarkup,
  validateSafeButtonAction,
} from './buttonActions';
import {
  TIKTEK_BASE_URL,
  TIKTEK_CATALOG_URLS,
  computeNextAssociatedIds,
  getExplicitlyAssociatedReferenceBooks,
  getLinkableLibraryPdfs,
  resolveTiktekUrl,
} from './referenceIsolation';

const makeBook = (id: number, overrides: Partial<BookMeta> = {}): BookMeta => ({
  id,
  title: `Book ${id}`,
  displayName: `Book ${id}`,
  catalogId: null,
  contentHash: `hash-${id}`,
  contentType: 'pdf',
  pageCount: 20,
  progressPage: 1,
  byteSize: 1024,
  favorite: false,
  shelf: '',
  tags: [],
  addedAtMs: 1000 * id,
  lastOpenedAtMs: 1000 * id,
  deletedAt: null,
  customToc: [],
  ...overrides,
});

test('Newly imported book NEVER automatically becomes a reference for another book', () => {
  const activeBook = makeBook(1);
  const newlyImportedBook = makeBook(2);
  const thirdBook = makeBook(3);

  const refsForBook1 = getExplicitlyAssociatedReferenceBooks(activeBook, [
    activeBook,
    newlyImportedBook,
    thirdBook,
  ]);
  assert.deepEqual(refsForBook1, []);

  // Even after explicitly linking book 2 to book 1, book 3 must NOT inherit it,
  // and book 2 must NOT see book 1 as its reference.
  const linkedIds = computeNextAssociatedIds(activeBook.associatedReferenceIds, 2, 1, 'link');
  const updatedBook1 = { ...activeBook, associatedReferenceIds: linkedIds };

  const afterLinkBook1 = getExplicitlyAssociatedReferenceBooks(updatedBook1, [
    updatedBook1,
    newlyImportedBook,
    thirdBook,
  ]);
  assert.deepEqual(afterLinkBook1.map((b) => b.id), [2]);

  const refsForBook2 = getExplicitlyAssociatedReferenceBooks(newlyImportedBook, [
    updatedBook1,
    newlyImportedBook,
    thirdBook,
  ]);
  assert.deepEqual(refsForBook2, []);

  const refsForBook3 = getExplicitlyAssociatedReferenceBooks(thirdBook, [
    updatedBook1,
    newlyImportedBook,
    thirdBook,
  ]);
  assert.deepEqual(refsForBook3, []);

  // Candidate list for book 1 excludes self (1) and already-linked (2)
  const linkable = getLinkableLibraryPdfs(updatedBook1, [
    updatedBook1,
    newlyImportedBook,
    thirdBook,
  ]);
  assert.deepEqual(linkable.map((b) => b.id), [3]);

  // Unlinking removes cleanly
  const unlinked = computeNextAssociatedIds(updatedBook1.associatedReferenceIds, 2, 1, 'unlink');
  assert.deepEqual(unlinked, []);
});

test('Tiktek URL resolution prioritizes per-book URL, then catalog ID, then base URL', () => {
  assert.equal(resolveTiktekUrl(null), TIKTEK_BASE_URL);
  assert.equal(resolveTiktekUrl(makeBook(1, { catalogId: 'MATH2A' })), TIKTEK_CATALOG_URLS.MATH2A);
  assert.equal(
    resolveTiktekUrl(
      makeBook(1, {
        catalogId: 'MATH2A',
        tiktekUrl: 'https://tiktek.com/il/heb-index.htm#/custom-path',
      })
    ),
    'https://tiktek.com/il/heb-index.htm#/custom-path'
  );
  // Reject unsafe javascript: URL
  assert.equal(
    resolveTiktekUrl(makeBook(1, { catalogId: 'MATH1', tiktekUrl: 'javascript:alert(1)' })),
    TIKTEK_CATALOG_URLS.MATH1
  );
});

test('Restored 16 themes + obsidian-oled and legacy alias mapping', () => {
  assert.ok(THEME_PRESETS.length >= 17);
  const expectedOriginalIds = [
    'dark',
    'midnight',
    'light',
    'sepia',
    'paper',
    'forest',
    'ocean',
    'rose',
    'lavender',
    'mint',
    'amber',
    'slate',
    'plum',
    'crimson',
    'solarized',
    'contrast',
  ];
  for (const id of expectedOriginalIds) {
    assert.ok(THEME_PRESETS.some((t) => t.id === id), `Missing theme ${id}`);
  }
  assert.equal(resolveThemeId('paper-light'), 'paper');
  assert.equal(resolveThemeId('midnight-ink'), 'midnight');
  assert.equal(resolveThemeId('dark'), 'dark');
});

test('Safe SVG sanitization & declarative button action validation', () => {
  assert.equal(sanitizeSvgMarkup('<svg><script>alert(1)</script></svg>'), null);
  assert.equal(sanitizeSvgMarkup('<svg onload="alert(1)"><path d="M0 0"/></svg>'), '<svg viewBox="0 0 24 24"><path d="M0 0"/></svg>');
  assert.equal(sanitizeSvgMarkup('<svg><foreignObject><div>x</div></foreignObject></svg>'), null);
  assert.ok(
    sanitizeSvgMarkup('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>')?.includes(
      '<circle'
    )
  );

  assert.equal(
    validateSafeButtonAction({ type: 'open_url', url: 'https://tiktek.com/il/heb-index.htm', target: 'panel' })
      .valid,
    true
  );
  assert.equal(
    validateSafeButtonAction({ type: 'open_url', url: 'javascript:alert(1)', target: 'tab' }).valid,
    false
  );
  assert.equal(
    validateSafeButtonAction({ type: 'open_calculator', mode: 'MATRIX' }).valid,
    true
  );

  assert.equal(normalizeShortcutString('ctrl+alt+t'), 'Ctrl+Alt+T');
  assert.equal(
    matchesShortcutEvent(
      { key: 't', ctrlKey: false, altKey: true, shiftKey: false, metaKey: false },
      'Alt+T'
    ),
    true
  );
  assert.equal(
    matchesShortcutEvent(
      { key: 't', ctrlKey: true, altKey: true, shiftKey: false, metaKey: false },
      'Alt+T'
    ),
    false
  );
});

test('Button catalog resolution and zone sorting', () => {
  const spec = BUILTIN_BUTTON_CATALOG.find((b) => b.id === 'rdr_tiktek');
  assert.ok(spec);
  if (!spec) throw new Error('Expected rdr_tiktek in catalog');
  const resolved = resolveBuiltinButton(spec, {
    rdr_tiktek: {
      id: 'rdr_tiktek',
      zone: 'reader_toolbar',
      labelEn: 'Solutions',
      bgColor: '#2563EB',
      hidden: false,
    },
  });
  assert.equal(resolved.labelEn, 'Solutions');
  assert.equal(resolved.bgColor, '#2563EB');

  const customBtns: CustomButtonDef[] = [
    {
      id: 'c2',
      zone: 'reader_toolbar',
      labelHe: 'שני',
      labelEn: 'Second',
      icon: { kind: 'lucide', name: 'Star' },
      size: 'md',
      shape: 'rounded',
      order: 20,
      action: { type: 'open_calculator', mode: 'EQN' },
    },
    {
      id: 'c1',
      zone: 'reader_toolbar',
      labelHe: 'ראשון',
      labelEn: 'First',
      icon: { kind: 'glyph', text: 'F' },
      size: 'sm',
      shape: 'square',
      order: 5,
      action: { type: 'open_tiktek' },
    },
    {
      id: 'c3',
      zone: 'reader_toolbar',
      labelHe: 'מוסתר',
      labelEn: 'Hidden',
      icon: { kind: 'lucide', name: 'Globe' },
      size: 'md',
      shape: 'rounded',
      order: 1,
      hidden: true,
      action: { type: 'app_command', command: 'shortcuts' },
    },
  ];

  const sorted = getCustomButtonsForZone(customBtns, 'reader_toolbar');
  assert.deepEqual(
    sorted.map((b) => b.id),
    ['c1', 'c2']
  );
});
