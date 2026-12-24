import React, { useEffect, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ArrowLeft, ArrowRight, ExternalLink, ZoomIn, ZoomOut } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { disposePdfDocument, loadPdfFromUrl } from '../../services/pdfService';
import { isSafeHttpUrl } from '../../services/referenceIsolation';
import { PdfVirtualCanvas, type ZoomMode } from './PdfVirtualCanvas';

interface BuiltinPdfViewerProps {
  url: string;
  title: string;
  isExternalWeb?: boolean;
  onClose: () => void;
}

export const BuiltinPdfViewer: React.FC<BuiltinPdfViewerProps> = ({
  url,
  title,
  isExternalWeb = false,
  onClose,
}) => {
  const { preferences, copy } = useWorkspace();
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit-width');
  const [customScale, setCustomScale] = useState(1);

  useEffect(() => {
    if (isExternalWeb) return;
    let cancelled = false;
    let doc: PDFDocumentProxy | null = null;
    setLoadError(null);
    loadPdfFromUrl(url)
      .then((loaded) => {
        if (cancelled) {
          void disposePdfDocument(loaded);
          return;
        }
        doc = loaded;
        setPdf(loaded);
      })
      .catch((err) => {
        if (!cancelled) {
          console.error('Failed to load reference PDF:', err);
          setLoadError(
            preferences.language === 'he'
              ? 'לא ניתן לטעון את המסמך כרגע.'
              : 'Unable to load this document right now.'
          );
        }
      });

    return () => {
      cancelled = true;
      if (doc) void disposePdfDocument(doc);
    };
  }, [url, isExternalWeb, preferences.language]);

  const safeWebUrl = isExternalWeb && isSafeHttpUrl(url) ? url : '';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col daf-anim-fade"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <header
        className="glass-bar h-14 shrink-0 border-x-0 border-t-0 px-3 sm:px-5 flex items-center justify-between gap-3 safe-pt"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="glass-tile rounded-full inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold min-h-[38px] cursor-pointer"
          >
            {preferences.language === 'he' ? (
              <ArrowRight className="w-4 h-4" />
            ) : (
              <ArrowLeft className="w-4 h-4" />
            )}
            <span>{copy.backToLibrary}</span>
          </button>
          <h1 className="font-display text-sm font-bold truncate">{title}</h1>
        </div>

        {isExternalWeb && safeWebUrl ? (
          <a
            href={safeWebUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-tile rounded-full inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold shrink-0 min-h-[38px]"
            style={{ color: 'var(--accent-primary)' }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{copy.tiktekOpenExternal}</span>
          </a>
        ) : (
          pdf && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-mono-num px-2 tabular-nums" dir="ltr" style={{ color: 'var(--text-secondary)' }}>
                {currentPage} / {pdf.numPages}
              </span>
              <button
                type="button"
                onClick={() => {
                  setZoomMode('custom');
                  setCustomScale((s) => Math.max(0.5, s - 0.15));
                }}
                aria-label={copy.zoomOut}
                className="lg-glass-orb min-w-[36px] min-h-[36px] cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomMode('custom');
                  setCustomScale((s) => Math.min(2.4, s + 0.15));
                }}
                aria-label={copy.zoomIn}
                className="lg-glass-orb min-w-[36px] min-h-[36px] cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          )
        )}
      </header>

      <div className="flex-1 min-h-0 flex flex-col">
        {isExternalWeb && safeWebUrl ? (
          <iframe
            title={title}
            src={safeWebUrl}
            className="flex-1 w-full h-full border-0 bg-white"
            referrerPolicy="no-referrer-when-downgrade"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          />
        ) : pdf ? (
          <PdfVirtualCanvas
            pdf={pdf}
            initialPage={1}
            zoomMode={zoomMode}
            customScale={customScale}
            paperFilter={preferences.paperFilter}
            annotations={[]}
            annotationMode="select"
            activeAreaColor="amber"
            searchQuery=""
            onCurrentPageChange={setCurrentPage}
            onTextSelection={() => undefined}
            onAreaHighlightCreate={() => undefined}
            onSelectAnnotation={() => undefined}
            onPinchZoom={(nextScale) => {
              setZoomMode('custom');
              setCustomScale(nextScale);
            }}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center p-6 text-sm" style={{ color: 'var(--text-muted)' }}>
            {loadError || (preferences.language === 'he' ? 'טוען מסמך…' : 'Loading document…')}
          </div>
        )}
      </div>
    </div>
  );
};
