import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Type } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { segmentBionicWord } from '../../services/readerUtils';
import type { DocxHeading, DocxLineHeight, DocxWidth } from '../../types/library';

interface DocxReaderViewProps {
  html: string;
  headings: DocxHeading[];
  jumpToHeadingId?: { id: string; nonce: number } | null;
  paperFilter: 'original' | 'warm' | 'dark-invert';
  zoomScale: number;
}

const WIDTH_CLASS: Record<DocxWidth, string> = {
  narrow: 'max-w-[60ch]',
  medium: 'max-w-3xl',
  wide: 'max-w-5xl',
};

const LEADING_VALUE: Record<DocxLineHeight, string> = {
  compact: '1.5',
  normal: '1.72',
  relaxed: '1.92',
};

/**
 * Safely transforms text nodes inside an already-sanitized DOCX container for optional bionic fixation emphasis.
 * Never parses raw HTML strings into innerHTML.
 */
function applyBionicEmphasis(root: HTMLElement, enabled: boolean) {
  // Always unwrap existing spans first so toggling off/on is strictly idempotent.
  const existing = Array.from(root.querySelectorAll('strong[data-daf-bionic="1"]'));
  for (const node of existing) {
    const text = document.createTextNode(node.textContent || '');
    node.replaceWith(text);
  }
  root.normalize();

  if (!enabled) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CODE' || tag === 'PRE') {
        return NodeFilter.FILTER_REJECT;
      }
      if (!node.nodeValue || !node.nodeValue.trim()) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const raw = textNode.nodeValue || '';
    const tokens = raw.split(/(\s+)/);
    const frag = document.createDocumentFragment();
    for (const token of tokens) {
      if (!token || /^\s+$/.test(token)) {
        frag.appendChild(document.createTextNode(token));
        continue;
      }
      const { lead, tail } = segmentBionicWord(token);
      if (lead) {
        const strong = document.createElement('strong');
        strong.setAttribute('data-daf-bionic', '1');
        strong.className = 'font-bold';
        strong.textContent = lead;
        frag.appendChild(strong);
      }
      if (tail) {
        frag.appendChild(document.createTextNode(tail));
      }
    }
    textNode.replaceWith(frag);
  }
}

export const DocxReaderView: React.FC<DocxReaderViewProps> = ({
  html,
  jumpToHeadingId,
  paperFilter,
  zoomScale,
}) => {
  const { preferences, updatePreferences, copy } = useWorkspace();
  const containerRef = useRef<HTMLDivElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  useEffect(() => {
    if (!jumpToHeadingId || !containerRef.current) return;
    const target = containerRef.current.querySelector(`#${CSS.escape(jumpToHeadingId.id)}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [jumpToHeadingId]);

  useEffect(() => {
    if (!proseRef.current) return;
    applyBionicEmphasis(proseRef.current, preferences.docxBionicReading);
  }, [html, preferences.docxBionicReading]);

  const surfaceStyle: React.CSSProperties =
    paperFilter === 'warm'
      ? { backgroundColor: '#FBF6EA', color: '#3B2F23' }
      : paperFilter === 'dark-invert'
      ? { backgroundColor: '#10141C', color: '#E8EDF5' }
      : { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' };

  const computedFontPx = Math.round(preferences.docxFontSize * Math.max(0.8, Math.min(1.5, zoomScale)));
  const fontFamily =
    preferences.docxFontStyle === 'serif'
      ? '"Frank Ruhl Libre", Georgia, Cambria, "Times New Roman", serif'
      : 'var(--font-sans)';

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-y-auto px-3 sm:px-8 py-6"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Quiet Foliate / Apple Books Typography Bar Toggle */}
      <div className="sticky top-0 z-20 flex justify-end mb-3 pointer-events-none">
        <div className="pointer-events-auto relative">
          <button
            type="button"
            onClick={() => setControlsOpen((v) => !v)}
            aria-expanded={controlsOpen}
            aria-label={copy.typographyLabel}
            className={`glass-tile inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold min-h-[36px] cursor-pointer ${
              controlsOpen ? 'glass-tile-active' : ''
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>{copy.typographyLabel}</span>
          </button>

          {controlsOpen && (
            <div
              className="lg-popover rounded-[24px] absolute end-0 top-full mt-2 w-72 p-4 space-y-3 text-xs daf-anim-pop"
              style={{ color: 'var(--text-primary)' }}
            >
              {/* Font Style */}
              <div className="grid grid-cols-2 gap-1.5">
                {(['sans', 'serif'] as const).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => updatePreferences({ docxFontStyle: style })}
                    className="rounded-lg border py-1.5 font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        preferences.docxFontStyle === style ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor:
                        preferences.docxFontStyle === style
                          ? 'var(--accent-primary)'
                          : 'var(--border-hairline)',
                      color:
                        preferences.docxFontStyle === style
                          ? 'var(--accent-primary)'
                          : 'var(--text-primary)',
                      fontFamily:
                        style === 'serif' ? 'Georgia, Cambria, serif' : 'var(--font-sans)',
                    }}
                  >
                    {style === 'sans' ? copy.fontSans : copy.fontSerif}
                  </button>
                ))}
              </div>

              {/* Font Size */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      docxFontSize: Math.max(13, preferences.docxFontSize - 1),
                    })
                  }
                  aria-label={copy.zoomOut}
                  className="inline-flex items-center justify-center rounded-lg border min-w-[36px] min-h-[34px] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-num tabular-nums">{preferences.docxFontSize}px</span>
                <button
                  type="button"
                  onClick={() =>
                    updatePreferences({
                      docxFontSize: Math.min(24, preferences.docxFontSize + 1),
                    })
                  }
                  aria-label={copy.zoomIn}
                  className="inline-flex items-center justify-center rounded-lg border min-w-[36px] min-h-[34px] cursor-pointer"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Column Measure */}
              <div className="grid grid-cols-3 gap-1">
                {(['narrow', 'medium', 'wide'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => updatePreferences({ docxWidth: w })}
                    className="rounded-lg border py-1.5 cursor-pointer"
                    style={{
                      backgroundColor:
                        preferences.docxWidth === w ? 'var(--accent-soft)' : 'transparent',
                      borderColor:
                        preferences.docxWidth === w
                          ? 'var(--accent-primary)'
                          : 'var(--border-hairline)',
                      color:
                        preferences.docxWidth === w
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {w === 'narrow' ? copy.widthNarrow : w === 'medium' ? copy.widthMedium : copy.widthWide}
                  </button>
                ))}
              </div>

              {/* Line Height */}
              <div className="grid grid-cols-3 gap-1">
                {(['compact', 'normal', 'relaxed'] as const).map((lh) => (
                  <button
                    key={lh}
                    type="button"
                    onClick={() => updatePreferences({ docxLineHeight: lh })}
                    className="rounded-lg border py-1.5 cursor-pointer"
                    style={{
                      backgroundColor:
                        preferences.docxLineHeight === lh ? 'var(--accent-soft)' : 'transparent',
                      borderColor:
                        preferences.docxLineHeight === lh
                          ? 'var(--accent-primary)'
                          : 'var(--border-hairline)',
                      color:
                        preferences.docxLineHeight === lh
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {lh === 'compact'
                      ? copy.leadingCompact
                      : lh === 'normal'
                      ? copy.leadingNormal
                      : copy.leadingRelaxed}
                  </button>
                ))}
              </div>

              {/* Fixation Emphasis */}
              <label className="flex items-center justify-between gap-2 pt-1 border-t cursor-pointer" style={{ borderColor: 'var(--border-hairline)' }}>
                <span>{copy.bionicReading}</span>
                <input
                  type="checkbox"
                  checked={preferences.docxBionicReading}
                  onChange={(e) => updatePreferences({ docxBionicReading: e.target.checked })}
                  className="accent-[var(--accent-primary)] w-4 h-4"
                />
              </label>
            </div>
          )}
        </div>
      </div>

      <article
        className={`${WIDTH_CLASS[preferences.docxWidth]} mx-auto rounded-lg border px-6 sm:px-12 py-9 transition-[max-width] duration-200`}
        style={{
          ...surfaceStyle,
          borderColor: 'var(--border-hairline)',
          fontSize: `${computedFontPx}px`,
          lineHeight: LEADING_VALUE[preferences.docxLineHeight],
          fontFamily,
        }}
      >
        <div
          ref={proseRef}
          className="docx-prose"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </article>
    </div>
  );
};
