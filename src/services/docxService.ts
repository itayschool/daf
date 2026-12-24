import DOMPurify from 'dompurify';
import type { DocxHeading } from '../types/library';

export interface ParsedDocxResult {
  html: string;
  headings: DocxHeading[];
  estimatedPages: number;
}

export async function parseDocxBuffer(buffer: ArrayBuffer): Promise<ParsedDocxResult> {
  const mammothModule = await import('mammoth');
  const mammoth = mammothModule.default ?? mammothModule;
  const result = await mammoth.convertToHtml(
    { arrayBuffer: buffer.slice(0) },
    {
      convertImage: mammoth.images.imgElement((image) =>
        image.read('base64').then((imageBuffer) => ({
          src: `data:${image.contentType};base64,${imageBuffer}`,
        }))
      ),
    }
  );

  const rawHtml = result.value || '';
  const sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['dir', 'id'],
  });

  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'text/html');
  const headings: DocxHeading[] = [];

  const headingNodes = doc.querySelectorAll('h1, h2, h3, h4');
  headingNodes.forEach((node, index) => {
    const title = (node.textContent || '').trim();
    if (!title) return;
    const id = `docx-h-${index + 1}`;
    node.setAttribute('id', id);
    const level = Number(node.tagName.slice(1)) || 2;
    headings.push({ id, title, level });
  });

  // Auto-detect RTL blocks cleanly per paragraph/heading
  doc.querySelectorAll('p, h1, h2, h3, h4, li, td, th').forEach((el) => {
    const text = (el.textContent || '').trim();
    if (/[\u0590-\u05FF]/.test(text)) {
      el.setAttribute('dir', 'rtl');
    } else if (/^[A-Za-z0-9]/.test(text)) {
      el.setAttribute('dir', 'ltr');
    }
  });

  const textLen = (doc.body.textContent || '').trim().length;
  const estimatedPages = Math.max(1, Math.ceil(textLen / 1800));

  return {
    html: doc.body.innerHTML,
    headings,
    estimatedPages,
  };
}
