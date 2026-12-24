import {
  getDocument,
  GlobalWorkerOptions,
  TextLayer,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type PDFPageProxy,
  type RenderTask,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { TocItem, TocSubItem } from '../types/library';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const loadingTaskMap = new WeakMap<PDFDocumentProxy, PDFDocumentLoadingTask>();

export interface PdfSearchMatch {
  id: string;
  page: number;
  snippet: string;
  matchIndexInPage: number;
}

export async function loadPdfFromBuffer(buffer: ArrayBuffer): Promise<PDFDocumentProxy> {
  const copy = buffer.slice(0);
  const task = getDocument({ data: copy });
  const doc = await task.promise;
  loadingTaskMap.set(doc, task);
  return doc;
}

export async function loadPdfFromUrl(url: string): Promise<PDFDocumentProxy> {
  const task = getDocument({ url });
  const doc = await task.promise;
  loadingTaskMap.set(doc, task);
  return doc;
}

export async function disposePdfDocument(pdf: PDFDocumentProxy): Promise<void> {
  try {
    await pdf.cleanup();
  } catch {
    // Ignore cleanup errors on already destroyed docs
  }
  const task = loadingTaskMap.get(pdf);
  if (task) {
    loadingTaskMap.delete(pdf);
    try {
      await task.destroy();
    } catch {
      // Ignore already destroyed task
    }
  }
}

export async function inspectPdfMetadata(
  buffer: ArrayBuffer
): Promise<{ pageCount: number; thumbBlob: Blob | null }> {
  const pdf = await loadPdfFromBuffer(buffer);
  try {
    const pageCount = pdf.numPages;
    let thumbBlob: Blob | null = null;
    if (pageCount > 0) {
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const targetWidth = 320;
      const scale = targetWidth / Math.max(1, viewport.width);
      const thumbViewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(thumbViewport.width));
      canvas.height = Math.max(1, Math.floor(thumbViewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: thumbViewport, canvas }).promise;
        thumbBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.78)
        );
      }
      page.cleanup();
    }
    return { pageCount, thumbBlob };
  } finally {
    await disposePdfDocument(pdf);
  }
}

export async function renderPdfPageToPngBlob(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  scale = 2,
  rotationOffset = 0
): Promise<Blob | null> {
  const safePage = Math.max(1, Math.min(pdf.numPages, pageNumber));
  const page = await pdf.getPage(safePage);
  try {
    const rotation = (page.rotate + rotationOffset + 360) % 360;
    const viewport = page.getViewport({ scale, rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png')
    );
  } finally {
    page.cleanup();
  }
}

export async function extractPdfOutline(pdf: PDFDocumentProxy): Promise<TocItem[]> {
  try {
    const outline = await pdf.getOutline();
    if (!outline || outline.length === 0) return [];

    const resolveNodes = async (
      items: NonNullable<Awaited<ReturnType<PDFDocumentProxy['getOutline']>>>
    ): Promise<TocItem[]> => {
      const result: TocItem[] = [];
      for (const item of items) {
        let pageNum = 1;
        try {
          if (typeof item.dest === 'string') {
            const dest = await pdf.getDestination(item.dest);
            if (Array.isArray(dest) && dest[0]) {
              const idx = await pdf.getPageIndex(dest[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
              pageNum = idx + 1;
            }
          } else if (Array.isArray(item.dest) && item.dest[0]) {
            const idx = await pdf.getPageIndex(item.dest[0] as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
            pageNum = idx + 1;
          }
        } catch {
          pageNum = 1;
        }
        const children: TocSubItem[] | undefined = item.items?.length
          ? (await resolveNodes(item.items)).map((c) => ({
              title: c.title,
              page: c.page,
              id: c.id,
            }))
          : undefined;
        result.push({
          title: item.title || `Page ${pageNum}`,
          page: pageNum,
          children,
        });
      }
      return result;
    };

    return await resolveNodes(outline);
  } catch {
    return [];
  }
}

// Bounded FIFO/priority render queue to keep memory and CPU responsive on large PDFs
interface QueuedTask {
  key: string;
  priority: number;
  run: () => Promise<void>;
  cancel: () => void;
}

class BoundedRenderQueue {
  private activeCount = 0;
  private readonly maxConcurrent = 2;
  private queue: QueuedTask[] = [];
  private activeCancels = new Map<string, () => void>();

  enqueue(task: QueuedTask): () => void {
    this.cancelKey(task.key);
    this.queue.push(task);
    this.queue.sort((a, b) => a.priority - b.priority);
    this.pump();

    return () => {
      this.cancelKey(task.key);
    };
  }

  cancelKey(key: string): void {
    const idx = this.queue.findIndex((t) => t.key === key);
    if (idx !== -1) {
      const [removed] = this.queue.splice(idx, 1);
      removed.cancel();
    }
    const activeCancel = this.activeCancels.get(key);
    if (activeCancel) {
      activeCancel();
      this.activeCancels.delete(key);
    }
  }

  private pump(): void {
    while (this.activeCount < this.maxConcurrent && this.queue.length > 0) {
      const next = this.queue.shift();
      if (!next) break;
      this.activeCount += 1;
      this.activeCancels.set(next.key, next.cancel);
      next
        .run()
        .catch((err) => {
          console.error('PDF render error:', err);
        })
        .finally(() => {
          this.activeCount = Math.max(0, this.activeCount - 1);
          this.activeCancels.delete(next.key);
          this.pump();
        });
    }
  }
}

export const pdfRenderQueue = new BoundedRenderQueue();

export interface PageRenderHandle {
  cancel: () => void;
}

export function schedulePdfPageRender(params: {
  renderKey: string;
  priority: number;
  page: PDFPageProxy;
  scale: number;
  rotationOffset?: number;
  canvas: HTMLCanvasElement;
  textLayerContainer: HTMLElement | null;
  searchQuery?: string;
  activeMatchIndexInPage?: number;
  onComplete?: () => void;
}): PageRenderHandle {
  let cancelled = false;
  let activeRenderTask: RenderTask | null = null;
  let activeTextLayer: TextLayer | null = null;

  const cancel = () => {
    cancelled = true;
    try {
      activeRenderTask?.cancel();
    } catch {
      // Ignore already cancelled render tasks
    }
    try {
      activeTextLayer?.cancel();
    } catch {
      // Ignore already cancelled text layers
    }
  };

  const removeFromQueue = pdfRenderQueue.enqueue({
    key: params.renderKey,
    priority: params.priority,
    cancel,
    run: async () => {
      if (cancelled) return;
      const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
      const rotation = (params.page.rotate + (params.rotationOffset || 0) + 360) % 360;
      const viewport = params.page.getViewport({ scale: params.scale, rotation });
      const canvas = params.canvas;
      const visibleCtx = canvas.getContext('2d', { alpha: false });
      if (!visibleCtx || cancelled) return;

      // Cap maximum backing store side so oversized viewports remain fast and sharp
      const maxDim = 2800;
      const dimLimitScale = Math.min(
        1,
        maxDim / Math.max(1, viewport.width * rawDpr, viewport.height * rawDpr)
      );
      const effectiveDpr = Math.max(1, rawDpr * dimLimitScale);
      const targetW = Math.max(1, Math.floor(viewport.width * effectiveDpr));
      const targetH = Math.max(1, Math.floor(viewport.height * effectiveDpr));

      // Render into an offscreen buffer so existing visible bitmap stays sharp during zoom
      const bufferCanvas = document.createElement('canvas');
      bufferCanvas.width = targetW;
      bufferCanvas.height = targetH;
      const bufferCtx = bufferCanvas.getContext('2d', { alpha: false });
      if (!bufferCtx || cancelled) return;

      bufferCtx.fillStyle = '#FFFFFF';
      bufferCtx.fillRect(0, 0, targetW, targetH);

      activeRenderTask = params.page.render({
        canvasContext: bufferCtx,
        viewport,
        canvas: bufferCanvas,
        transform: effectiveDpr !== 1 ? [effectiveDpr, 0, 0, effectiveDpr, 0, 0] : undefined,
      });

      try {
        await activeRenderTask.promise;
      } catch (err) {
        bufferCanvas.width = 0;
        bufferCanvas.height = 0;
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('Rendering cancelled')) {
          throw err;
        }
        return;
      }

      if (cancelled) {
        bufferCanvas.width = 0;
        bufferCanvas.height = 0;
        return;
      }

      // Atomic swap onto visible canvas without any blank frame
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      visibleCtx.setTransform(1, 0, 0, 1, 0, 0);
      visibleCtx.drawImage(bufferCanvas, 0, 0);
      bufferCanvas.width = 0;
      bufferCanvas.height = 0;

      // Immediately reveal the crisp rendered page before hydrating text layer
      if (!cancelled) {
        params.onComplete?.();
      }

      if (params.textLayerContainer) {
        const container = params.textLayerContainer;
        container.innerHTML = '';
        container.style.width = `${Math.floor(viewport.width)}px`;
        container.style.height = `${Math.floor(viewport.height)}px`;

        try {
          const textContent = await params.page.getTextContent();
          if (cancelled) return;
          activeTextLayer = new TextLayer({
            textContentSource: textContent,
            container,
            viewport,
          });
          await activeTextLayer.render();
          if (cancelled) return;
          if (params.searchQuery && params.searchQuery.trim()) {
            highlightTextLayerMatches(
              container,
              params.searchQuery.trim(),
              params.activeMatchIndexInPage
            );
          }
        } catch {
          // Non-fatal if text layer fails on malformed PDF fonts
        }
      }
    },
  });

  return {
    cancel: () => {
      cancel();
      removeFromQueue();
    },
  };
}

export function highlightTextLayerMatches(
  container: HTMLElement,
  query: string,
  activeIndex?: number
): void {
  const normalizedQuery = query.trim().toLowerCase();
  const spans = Array.from(container.querySelectorAll('span'));
  let matchCounter = 0;

  for (const span of spans) {
    span.classList.remove('search-hit', 'search-hit-active');
    const text = (span.textContent || '').toLowerCase();
    if (!normalizedQuery || !text.includes(normalizedQuery)) continue;
    span.classList.add('search-hit');
    if (typeof activeIndex === 'number' && matchCounter === activeIndex) {
      span.classList.add('search-hit-active');
    }
    matchCounter += 1;
  }
}

export async function searchPdfDocument(params: {
  pdf: PDFDocumentProxy;
  query: string;
  signal: AbortSignal;
  onProgress: (done: number, total: number) => void;
  onMatchBatch: (matches: PdfSearchMatch[]) => void;
}): Promise<void> {
  const q = params.query.trim().toLowerCase();
  if (!q) return;

  const total = params.pdf.numPages;
  for (let pageNum = 1; pageNum <= total; pageNum += 1) {
    if (params.signal.aborted) return;

    const page = await params.pdf.getPage(pageNum);
    if (params.signal.aborted) {
      page.cleanup();
      return;
    }

    const content = await page.getTextContent();
    const strings = content.items
      .map((it) => ('str' in it ? it.str : ''))
      .filter(Boolean);
    const fullText = strings.join(' ');
    const lowerText = fullText.toLowerCase();

    const pageMatches: PdfSearchMatch[] = [];
    let searchFrom = 0;
    let idxInPage = 0;

    while (searchFrom < lowerText.length) {
      const found = lowerText.indexOf(q, searchFrom);
      if (found === -1) break;

      const start = Math.max(0, found - 36);
      const end = Math.min(fullText.length, found + q.length + 52);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < fullText.length ? '…' : '';
      const snippet = `${prefix}${fullText.slice(start, end).trim()}${suffix}`;

      pageMatches.push({
        id: `${pageNum}-${idxInPage}`,
        page: pageNum,
        snippet,
        matchIndexInPage: idxInPage,
      });
      idxInPage += 1;
      searchFrom = found + Math.max(1, q.length);
    }

    page.cleanup();
    if (pageMatches.length > 0) {
      params.onMatchBatch(pageMatches);
    }
    params.onProgress(pageNum, total);

    // Yield back to UI thread so scrolling and typing remain smooth
    if (pageNum % 3 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }
}
