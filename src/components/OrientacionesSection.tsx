import { useEffect, useState } from 'react';
import { BookOpen, Download, Eye, X } from 'lucide-react';
import { PdfCanvasViewer } from './PdfCanvasViewer';

export const ORIENTACIONES_PDF_URL =
  '/assets/aistudio/Orientaciones_Suspension_Jardines_VTF_SLEP_Aconcagua_43efb3c1.pdf';
export const ORIENTACIONES_FILENAME =
  'Orientaciones_Suspension_Jardines_VTF_SLEP_Aconcagua.pdf';

interface OrientacionesSectionProps {
  compact?: boolean;
}

export function OrientacionesSection({ compact = false }: OrientacionesSectionProps) {
  const [viewerOpen, setViewerOpen] = useState(false);

  useEffect(() => {
    if (!viewerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setViewerOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerOpen]);

  return (
    <>
      <section
        aria-label="Orientaciones oficiales"
        className={
          compact
            ? 'bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4'
            : 'w-full max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pb-8'
        }
      >
        <div
          className={
            compact
              ? 'contents'
              : 'bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4'
          }
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug">
                Orientaciones para la Gestión de Suspensiones VTF
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Documento oficial SLEP Aconcagua (7 páginas) · Modalidad A (10 días
                hábiles), Modalidad B (5 días hábiles), Anexo 1 y Anexo 2.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setViewerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Eye className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <span>Visualizar</span>
            </button>
            <a
              href={ORIENTACIONES_PDF_URL}
              download={ORIENTACIONES_FILENAME}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Descargar PDF</span>
            </a>
          </div>
        </div>
      </section>

      {viewerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="orientaciones-modal-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h2
                  id="orientaciones-modal-title"
                  className="font-bold text-sm sm:text-base text-slate-900 truncate"
                >
                  Orientaciones para Gestionar la Suspensión en la Atención de Niñas y Niños
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  SLEP del Aconcagua · Jardines Infantiles y Salas Cuna VTF JUNJI (7 páginas)
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={ORIENTACIONES_PDF_URL}
                  download={ORIENTACIONES_FILENAME}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Descargar PDF</span>
                  <span className="sm:hidden">PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setViewerOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                  aria-label="Cerrar orientaciones"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <PdfCanvasViewer
                url={ORIENTACIONES_PDF_URL}
                downloadFilename={ORIENTACIONES_FILENAME}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
