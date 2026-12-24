import type { SafeButtonAction } from '../types/library';
import { isSafeHttpUrl } from './referenceIsolation';

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
]);

/**
 * Pure, strict SVG sanitizer usable in both browser & Node unit tests.
 * Strips scripts, event handlers, foreignObject, external hrefs, and unsafe elements.
 */
export function sanitizeSvgMarkup(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  if (!trimmed || !trimmed.toLowerCase().includes('<svg')) return null;

  // Reject dangerous primitives up front
  if (/<\s*(script|foreignObject|iframe|object|embed|style|link|meta)\b/i.test(trimmed)) {
    return null;
  }

  // Strip event handlers (on*) and javascript:/data: URIs
  let cleaned = trimmed
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');

  // Ensure every tag is in the allowed vector primitive allowlist
  const tagMatches = cleaned.match(/<\/?\s*([a-zA-Z0-9:_-]+)/g) ?? [];
  for (const tagToken of tagMatches) {
    const tagName = tagToken.replace(/^<\/?\s*/, '').toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tagName)) {
      return null;
    }
  }

  // Ensure root <svg> has safe sizing attributes without scriptability
  cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
    const hasViewBox = /viewBox\s*=/i.test(attrs);
    return `<svg${attrs}${hasViewBox ? '' : ' viewBox="0 0 24 24"'}>`;
  });

  return cleaned;
}

export function validateSafeButtonAction(action: SafeButtonAction): {
  valid: boolean;
  error?: string;
} {
  switch (action.type) {
    case 'navigate_view':
      return { valid: action.view === 'library' || action.view === 'settings' };
    case 'open_calculator':
      return { valid: true };
    case 'open_reference':
      return { valid: Boolean(action.catalogId?.trim()) };
    case 'open_tiktek':
      if (action.url && !isSafeHttpUrl(action.url)) {
        return { valid: false, error: 'Tiktek URL must use http:// or https://' };
      }
      return { valid: true };
    case 'open_book':
      return { valid: typeof action.bookId === 'number' && action.bookId > 0 };
    case 'open_url':
      if (!isSafeHttpUrl(action.url)) {
        return { valid: false, error: 'URL must start with https:// or http://' };
      }
      return { valid: true };
    case 'reader_command':
    case 'app_command':
      return { valid: true };
    default:
      return { valid: false, error: 'Unsupported action type' };
  }
}

export function normalizeShortcutString(raw: string): string {
  const parts = raw
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return '';
  const mods: string[] = [];
  let key = '';
  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'ctrl' || low === 'control') mods.push('Ctrl');
    else if (low === 'alt' || low === 'option') mods.push('Alt');
    else if (low === 'shift') mods.push('Shift');
    else if (low === 'meta' || low === 'cmd' || low === 'command') mods.push('Meta');
    else key = part.length === 1 ? part.toUpperCase() : part;
  }
  const uniqueMods = Array.from(new Set(mods));
  return key ? [...uniqueMods, key].join('+') : uniqueMods.join('+');
}

export function matchesShortcutEvent(
  e: {
    key: string;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    metaKey: boolean;
  },
  shortcut?: string
): boolean {
  if (!shortcut || !shortcut.trim()) return false;
  const normalized = normalizeShortcutString(shortcut);
  if (!normalized) return false;
  const tokens = normalized.split('+');
  const expectedKey = tokens[tokens.length - 1];
  const mods = new Set(tokens.slice(0, -1));

  if (e.ctrlKey !== mods.has('Ctrl')) return false;
  if (e.altKey !== mods.has('Alt')) return false;
  if (e.shiftKey !== mods.has('Shift')) return false;
  if (e.metaKey !== mods.has('Meta')) return false;

  const actualKey = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return actualKey.toLowerCase() === expectedKey.toLowerCase();
}
