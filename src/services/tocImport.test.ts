import test from 'node:test';
import assert from 'node:assert/strict';
import { getTocAiPrompt, parseTocImport, TOC_IMPORT_EXAMPLE } from './tocImport';

test('parseTocImport parses exact Hebrew example format', () => {
  const result = parseTocImport(TOC_IMPORT_EXAMPLE);
  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.items, [
    { title: 'התיאוריה של ניוטון - השלישית', page: 12 },
    { title: 'התיאוריה של שלומי - הארוחה הסופית', page: 13 },
    { title: 'התיאוריה של מיגואל', page: 124 },
  ]);
});

test('parseTocImport handles smart quotes, fences, and trailing comma', () => {
  const input = '```text\n[“Intro” page: 1,\n“Chapter 2” page:15,]\n```';
  const result = parseTocImport(input);
  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.items, [
    { title: 'Intro', page: 1 },
    { title: 'Chapter 2', page: 15 },
  ]);
});

test('parseTocImport clamps page numbers when maxPage provided', () => {
  const result = parseTocImport('["A" page:5, "B" page:999]', 100);
  assert.equal(result.errors.length, 0);
  assert.equal(result.items[0].page, 5);
  assert.equal(result.items[1].page, 100);
});

test('parseTocImport flags invalid page numbers and empty input', () => {
  const empty = parseTocImport('   ');
  assert.equal(empty.items.length, 0);
  assert.ok(empty.errors.length > 0);

  const bad = parseTocImport('["Bad" page:0, "Good" page:4]');
  assert.equal(bad.items.length, 1);
  assert.equal(bad.items[0].title, 'Good');
  assert.equal(bad.errors.length, 1);
});

test('getTocAiPrompt includes no-fluff instruction in both languages', () => {
  const en = getTocAiPrompt('en');
  assert.match(en, /no starter text/i);
  assert.match(en, /no ending message/i);

  const he = getTocAiPrompt('he');
  assert.match(he, /ללא משפטי פתיחה/);
  assert.match(he, /ללא משפטי סיום/);
});
