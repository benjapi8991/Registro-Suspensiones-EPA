import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { AlertCircle, Download, Loader2, ZoomIn, ZoomOut } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

interface PdfCanvasViewerProps {
  url: string;
  downloadFilename?: string;
  onDownload?: () => void;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  containerWidth: number;
  zoom: number;
}

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  containerWidth,
  zoom,
}: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    async function renderPage() {
      const canvas = canvasRef.current;
      if (!canvas || containerWidth <= 0) return;

      const page = await pdfDoc.getPage(pageNumber);
      if (cancelled) return;

      const baseViewport = page.getViewport({ scale: 1 });
      const availableWidth = Math.max(260, containerWidth - 24);
      const fitScale = Math.min(availableWidth / baseViewport.width, 1.5);
      const effectiveScale = fitScale * zoom;
      const outputScale = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: effectiveScale });

      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      renderTask = page.render({
        canvas,
        viewport,
        transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
      });

      await renderTask.promise;
      if (!cancelled) {
        setRendered(true);
      }
    }

    renderPage().catch((err: unknown) => {
      if (err instanceof Error && err.name === 'RenderingCancelledException') return;
      // Individual page render cancellation or transient resize redraws are ignored.
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, containerWidth, zoom]);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden max-w-full">
        <canvas
          ref={canvasRef}
          className={`block max-w-none transition-opacity ${rendered ? 'opacity-100' : 'opacity-40'}`}
          aria-label={`Página ${pageNumber}`}
        />
      </div>
      <span className="text-[11px] font-mono tabular-nums text-slate-500">
        Página {pageNumber}
      </span>
    </div>
  );
}

export function PdfCanvasViewer({
  url,
  downloadFilename,
  onDownload,
}: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      setContainerWidth(el.clientWidth);
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadingTask = pdfjsLib.getDocument({ url });

    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setPageCount(0);

    loadingTask.promise
      .then((doc) => {
        if (cancelled) {
          return;
        }
        setPdfDoc(doc);
        setPageCount(doc.numPages);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) {
          setError('No se pudo mostrar la vista previa del PDF en este dispositivo.');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      void loadingTask.destroy();
    };
  }, [url]);

  const pageNumbers = Array.from({ length: pageCount }, (_, idx) => idx + 1);

  return (
    <div className="w-full h-full flex flex-col min-h-0 bg-slate-100">
      {/* Compact Viewer Toolbar */}
      {!loading && !error && pageCount > 0 && (
        <div className="px-4 py-2 bg-white border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs font-semibold text-slate-600 font-mono tabular-nums">
            {pageCount} {pageCount === 1 ? 'página' : 'páginas'}
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
              disabled={zoom <= 0.75}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 cursor-pointer"
              aria-label="Alejar"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2 py-1 rounded-lg text-xs font-mono tabular-nums font-semibold text-slate-700 hover:bg-slate-100 min-w-[3.25rem] cursor-pointer"
              title="Restablecer zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.75, Math.round((z + 0.15) * 100) / 100))}
              disabled={zoom >= 1.75}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-slate-700 cursor-pointer"
              aria-label="Acercar"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Canvas Pages */}
      <div
        ref={containerRef}
        className="flex-1 min-h-0 overflow-auto p-3 sm:p-5 flex flex-col items-center gap-5"
      >
        {loading && (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 py-12 text-slate-600">
            <Loader2 className="w-6 h-6 animate-spin text-blue-700" aria-hidden="true" />
            <p className="text-sm font-medium">Cargando páginas del documento...</p>
          </div>
        )}

        {!loading && error && (
          <div className="max-w-md my-auto bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">{error}</p>
            <p className="text-xs text-slate-500">
              Puedes descargarlo directamente para abrirlo en tu lector de PDF.
            </p>
            {onDownload ? (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Descargar PDF</span>
              </button>
            ) : (
              <a
                href={url}
                download={downloadFilename || 'documento.pdf'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Descargar PDF</span>
              </a>
            )}
          </div>
        )}

        {!loading && !error && pdfDoc && containerWidth > 0 && (
          <>
            {pageNumbers.map((num) => (
              <PdfPageCanvas
                key={num}
                pdfDoc={pdfDoc}
                pageNumber={num}
                containerWidth={containerWidth}
                zoom={zoom}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
