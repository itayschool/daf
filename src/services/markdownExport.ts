import type { AnnotationRecord, BookMeta } from '../types/library';

export function buildAnnotationsMarkdown(
  book: BookMeta,
  annotations: AnnotationRecord[]
): string {
  const title = book.displayName || book.title;
  const sorted = [...annotations].sort((a, b) => a.page - b.page || a.createdAt - b.createdAt);

  const lines: string[] = [
    `# ${title}`,
    '',
    `Exported: ${new Date().toISOString().slice(0, 10)} · ${sorted.length} study items`,
    '',
  ];

  const bookmarks = sorted.filter((a) => a.type === 'bookmark');
  const highlights = sorted.filter((a) => a.type !== 'bookmark');

  if (bookmarks.length > 0) {
    lines.push('## Bookmarks', '');
    for (const bm of bookmarks) {
      lines.push(`- **Page ${bm.page}**${bm.note ? ` — ${bm.note}` : ''}`);
    }
    lines.push('');
  }

  if (highlights.length > 0) {
    lines.push('## Highlights & Margin Notes', '');
    for (const hl of highlights) {
      const kind = hl.type === 'area-highlight' ? 'Region' : 'Highlight';
      lines.push(`### Page ${hl.page} · ${kind} (${hl.color})`);
      if (hl.text) {
        lines.push(`> ${hl.text.replace(/\n/g, '\n> ')}`);
      }
      if (hl.note) {
        lines.push('', `**Note:** ${hl.note}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
