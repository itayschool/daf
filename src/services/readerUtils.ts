import type { AnnotationRecord, HighlightColor, PdfLayoutMode, PdfRotation } from '../types/library';

export type AnnotationFilterKind = 'all' | 'highlights' | 'notes' | 'bookmarks';

export interface PageSpread {
  pages: number[];
  /** Primary anchor page for scrolling, progress tracking, and page counter. */
  anchorPage: number;
}

export interface BionicSegment {
  lead: string;
  tail: string;
}

/**
 * Normalizes any rotation step into a clean 0/90/180/270 degree angle.
 */
export function normalizeRotation(deg: number): PdfRotation {
  const normalized = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) {
    return normalized;
  }
  return 0;
}

/**
 * Rotates by +90 (clockwise) or -90 (counter-clockwise).
 */
export function stepRotation(current: PdfRotation, delta: 90 | -90): PdfRotation {
  return normalizeRotation(current + delta);
}

/**
 * Groups page numbers into display spreads for single-page, continuous, or two-page spread view.
 */
export function buildPageSpreads(
  totalPages: number,
  layoutMode: PdfLayoutMode,
  showCoverSeparately = true
): PageSpread[] {
  const count = Math.max(0, Math.floor(totalPages));
  if (count === 0) return [];

  if (layoutMode !== 'spread') {
    return Array.from({ length: count }, (_, idx) => ({
      pages: [idx + 1],
      anchorPage: idx + 1,
    }));
  }

  const spreads: PageSpread[] = [];
  let cursor = 1;

  if (showCoverSeparately) {
    spreads.push({ pages: [1], anchorPage: 1 });
    cursor = 2;
  }

  while (cursor <= count) {
    const next = cursor + 1;
    if (next <= count) {
      spreads.push({ pages: [cursor, next], anchorPage: cursor });
      cursor += 2;
    } else {
      spreads.push({ pages: [cursor], anchorPage: cursor });
      cursor += 1;
    }
  }

  return spreads;
}

/**
 * Finds the spread index containing a given 1-based page number.
 */
export function findSpreadIndexForPage(spreads: PageSpread[], pageNumber: number): number {
  if (spreads.length === 0) return -1;
  const clamped = Math.max(1, pageNumber);
  const exact = spreads.findIndex((s) => s.pages.includes(clamped));
  if (exact !== -1) return exact;
  return spreads.length - 1;
}

/**
 * Resolves the effective layout mode given the available container width.
 * Two-page spreads automatically step down to single-page mode on narrow screens.
 */
export function resolveEffectiveLayoutMode(
  requested: PdfLayoutMode,
  containerWidth: number
): PdfLayoutMode {
  if (requested === 'spread' && containerWidth > 0 && containerWidth < 880) {
    return 'single';
  }
  return requested;
}

/**
 * Estimates remaining reading time in whole minutes for study PDFs and books.
 */
export function estimateReadingMinutes(
  currentPage: number,
  totalPages: number,
  minutesPerPage = 1.5
): number {
  if (totalPages <= 0) return 0;
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage)), totalPages);
  const remainingPages = Math.max(0, totalPages - safeCurrent);
  if (remainingPages === 0) return 0;
  return Math.max(1, Math.round(remainingPages * minutesPerPage));
}

/**
 * Computes reading completion percentage in [0, 100].
 */
export function computeReadingPercent(currentPage: number, totalPages: number): number {
  if (totalPages <= 0) return 0;
  if (totalPages === 1) return currentPage >= 1 ? 100 : 0;
  const clamped = Math.min(Math.max(1, currentPage), totalPages);
  return Math.round((clamped / totalPages) * 100);
}

/**
 * Formats seconds as mm:ss (or h:mm:ss when >= 1 hour) with zero padding.
 */
export function formatTimerSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Splits a single word into bold fixation lead + normal tail for optional bionic reading mode.
 * Handles both Latin and Hebrew characters while preserving punctuation.
 */
export function segmentBionicWord(word: string): BionicSegment {
  if (!word) return { lead: '', tail: '' };
  const match = /^([^\p{L}\p{N}]*)([\p{L}\p{N}]+)(.*)$/u.exec(word);
  if (!match) return { lead: '', tail: word };

  const [, prefix, core, suffix] = match;
  const chars = Array.from(core);
  const len = chars.length;
  if (len <= 1) {
    return { lead: prefix + core, tail: suffix };
  }
  const leadCount = len <= 3 ? 1 : len <= 6 ? 2 : Math.ceil(len * 0.42);
  return {
    lead: prefix + chars.slice(0, leadCount).join(''),
    tail: chars.slice(leadCount).join('') + suffix,
  };
}

/**
 * Filters AnnotationRecord items by search query, kind, and highlight color.
 */
export function filterAnnotationRecords(
  records: AnnotationRecord[],
  options: {
    query: string;
    kind: AnnotationFilterKind;
    color: HighlightColor | null;
  }
): AnnotationRecord[] {
  const q = options.query.trim().toLowerCase();

  return records
    .filter((rec) => {
      if (options.kind === 'bookmarks') {
        if (rec.type !== 'bookmark') return false;
      } else if (options.kind === 'highlights') {
        if (rec.type === 'bookmark') return false;
      } else if (options.kind === 'notes') {
        if (rec.type === 'bookmark' || !rec.note.trim()) return false;
      }

      if (options.color) {
        if (rec.type === 'bookmark' || rec.color !== options.color) return false;
      }

      if (q) {
        const haystack = `${rec.text} ${rec.note} ${rec.page}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    })
    .sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);
}

/**
 * Formats a Zotero/Readwise-style quote citation string for copying to notes.
 */
export function formatQuoteCitation(params: {
  bookTitle: string;
  pageNumber: number;
  selectedText?: string;
  note?: string;
  language?: 'he' | 'en';
}): string {
  const { bookTitle, pageNumber, selectedText, note, language = 'he' } = params;
  const pageLabel = language === 'he' ? `עמ׳ ${pageNumber}` : `p. ${pageNumber}`;
  const source = `${bookTitle}, ${pageLabel}`;
  const lines: string[] = [];

  if (selectedText && selectedText.trim()) {
    lines.push(`> ${selectedText.trim()}`);
  }
  if (note && note.trim()) {
    lines.push(selectedText && selectedText.trim() ? `\n${note.trim()}` : note.trim());
  }
  lines.push(`— ${source}`);
  return lines.join('\n');
}

