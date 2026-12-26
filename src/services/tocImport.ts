import type { TocItem } from '../types/library';

export interface TocImportResult {
  items: TocItem[];
  errors: string[];
  rawCount: number;
}

/**
 * Ready-to-copy prompt template instructing any AI to convert a raw table of contents
 * into Atlas's exact import format with zero extra prose before or after.
 */
export function getTocAiPrompt(language: 'he' | 'en'): string {
  if (language === 'he') {
    return [
      'ערוך את תוכן העניינים הבא בדיוק לפי הפורמט שלמטה, ללא שינוי סדר או מספרי עמודים.',
      'תוכן עניינים: [הדבק כאן את תוכן העניינים]',
      'תבנית:',
      '["שם פרק 1" page:1,',
      '"שם פרק 2" page:12,',
      '"שם פרק 3" page:124]',
      'השב אך ורק עם הפלט המוכן להעתקה, ללא משפטי פתיחה כמו "הנה תוכן העניינים שלך" וללא משפטי סיום כמו "האם תרצה שאוסיף...".',
    ].join('\n');
  }

  return [
    'Edit the following table of contents into the following format, following it exactly as written:',
    'table of contents: [ADD TABLE HERE]',
    'template:',
    '["Newton\'s Third Theory" page:12,',
    '"Final Chapter - Summary" page:13,',
    '"Appendix A" page:124]',
    'After making it, send only the ready-to-copy message with no starter text (like "here is your ready to use table") and no ending message (like "would you like me to also...").',
  ].join('\n');
}

export const TOC_IMPORT_EXAMPLE = `[
"התיאוריה של ניוטון - השלישית" page:12,
"התיאוריה של שלומי - הארוחה הסופית" page:13,
"התיאוריה של מיגואל" page:124
]`;

/**
 * Normalizes smart quotes and parses user-supplied TOC formats such as:
 * ["Chapter 1" page:12, "Chapter 2" page:13]
 * Also tolerates newlines, missing outer brackets, trailing commas, and optional spaces after `page:`.
 */
export function parseTocImport(raw: string, maxPage?: number): TocImportResult {
  const errors: string[] = [];
  if (!raw || !raw.trim()) {
    return { items: [], errors: ['empty'], rawCount: 0 };
  }

  // Strip optional surrounding code fences if pasted directly from an AI response
  let cleaned = raw
    .trim()
    .replace(/^```[a-zA-Z]*\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // Strip matching outer square brackets
  if (cleaned.startsWith('[') && cleaned.endsWith(']')) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Normalize curly / Hebrew / typographic quotes to straight ASCII quotes
  cleaned = cleaned
    .replace(/[\u201C\u201D\u201E\u201F\u05F4]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");

  if (!cleaned) {
    return { items: [], errors: ['empty'], rawCount: 0 };
  }

  const items: TocItem[] = [];
  // Primary pattern: "title" page:12 (supports escaped quotes inside title)
  const entryRegex = /"((?:\\"|[^"])+)"\s*(?:page|p|עמוד|עמ)?\s*[:=\s]\s*(-?\d+)/gi;

  let match: RegExpExecArray | null;
  let matchedRanges: Array<[number, number]> = [];
  while ((match = entryRegex.exec(cleaned)) !== null) {
    matchedRanges.push([match.index, match.index + match[0].length]);
    const title = match[1].replace(/\\"/g, '"').trim();
    const pageNum = parseInt(match[2], 10);

    if (!title) {
      errors.push(`Missing title before page ${match[2]}`);
      continue;
    }
    if (!Number.isFinite(pageNum) || pageNum < 1) {
      errors.push(`Invalid page number for "${title}": ${match[2]}`);
      continue;
    }
    const clampedPage = maxPage && maxPage > 0 ? Math.min(maxPage, pageNum) : pageNum;
    items.push({ title, page: clampedPage });
  }

  // Fallback line-by-line parser for unquoted "Title - 12" or "Title page:12" entries
  if (items.length === 0 && errors.length === 0) {
    const lines = cleaned
      .split(/\r?\n|,/)
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      const m = line.match(/^(.+?)\s+(?:page|p|עמוד|עמ)\s*[:=]\s*(\d+)$/i);
      if (m) {
        const title = m[1].replace(/^["']|["']$/g, '').trim();
        const pageNum = parseInt(m[2], 10);
        if (title && pageNum >= 1) {
          const clampedPage = maxPage && maxPage > 0 ? Math.min(maxPage, pageNum) : pageNum;
          items.push({ title, page: clampedPage });
        } else {
          errors.push(line);
        }
      } else {
        errors.push(line);
      }
    }
    return { items, errors, rawCount: lines.length };
  }

  // Detect any leftover non-trivial text outside matched entries (ignoring commas/whitespace)
  let cursor = 0;
  for (const [start, end] of matchedRanges) {
    const gap = cleaned.slice(cursor, start).replace(/[\s,;]+/g, '');
    if (gap.length > 0) {
      errors.push(gap);
    }
    cursor = end;
  }
  const trailing = cleaned.slice(cursor).replace(/[\s,;]+/g, '');
  if (trailing.length > 0) {
    errors.push(trailing);
  }

  return {
    items,
    errors,
    rawCount: items.length + errors.length,
  };
}
