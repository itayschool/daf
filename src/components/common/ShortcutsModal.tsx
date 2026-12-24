import React from 'react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { ModalDialog } from './ModalDialog';

export const ShortcutsModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const { copy, preferences } = useWorkspace();

  const shortcuts =
    preferences.language === 'he'
      ? [
          { key: '⌘ / Ctrl + K', desc: 'פתיחת לוח פקודות וחיפוש מהיר' },
          { key: '⌘ / Ctrl + F', desc: 'חיפוש טקסט בתוך ה-PDF' },
          { key: 'F', desc: 'מצב מיקוד (הסתרת סרגל הקריאה)' },
          { key: 'R', desc: 'הפעלה/כיבוי של סרגל קריאה' },
          { key: 'Shift + R', desc: 'סיבוב העמוד ב-90°' },
          { key: '0', desc: 'התאמת עמוד לרוחב המסך' },
          { key: '[ / ] / חצים', desc: 'מעבר בין עמודים' },
          { key: '+ / - / Ctrl + גלגלת', desc: 'הגדלה והקטנה חלקה של התצוגה' },
          { key: 'Alt + C', desc: 'פתיחה/סגירה של המחשבון המדעי הצף' },
          { key: 'Alt + T', desc: 'פתיחת Tiktek בקורא' },
          { key: 'Escape', desc: 'סגירת חלוניות ומצב מיקוד' },
        ]
      : [
          { key: '⌘ / Ctrl + K', desc: 'Open Command Palette' },
          { key: '⌘ / Ctrl + F', desc: 'Search full PDF text' },
          { key: 'F', desc: 'Toggle Focus reading mode' },
          { key: 'R', desc: 'Toggle Reading Ruler guide' },
          { key: 'Shift + R', desc: 'Rotate page 90° clockwise' },
          { key: '0', desc: 'Fit page to width' },
          { key: '[ / ] / Arrows', desc: 'Previous / next page' },
          { key: '+ / - / Ctrl + Wheel', desc: 'Smooth focal-point zoom' },
          { key: 'Alt + C', desc: 'Toggle floating Casio scientific calculator' },
          { key: 'Alt + T', desc: 'Open Tiktek in Reader' },
          { key: 'Escape', desc: 'Close overlays and exit focus mode' },
        ];

  return (
    <ModalDialog open={open} title={copy.shortcutsTitle} onClose={onClose}>
      <div className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
        {shortcuts.map((s) => (
          <div
            key={s.key}
            className="flex items-center justify-between gap-4 py-2.5 text-sm"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <span>{s.desc}</span>
            <kbd
              className="rounded border px-2 py-0.5 text-xs font-mono-num shrink-0"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              {s.key}
            </kbd>
          </div>
        ))}
      </div>
    </ModalDialog>
  );
};
