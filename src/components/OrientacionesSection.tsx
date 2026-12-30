import { useEffect, useState } from 'react';
import { BookOpen, Download, Eye, X } from 'lucide-react';
import { PdfCanvasViewer } from './PdfCanvasViewer';

export const ORIENTACIONES_PDF_URL =
  '/assets/aistudio/Orientaciones_Suspension_Jardines_VTF_SLEP_Aconcagua_43efb3c1.pdf';
export const ORIENTACIONES_FILENAME =
  'Orientaciones_Suspension_Jardines_VTF_SLEP_Aconcagua.pdf';

export const INSTRUCTIVO_PDF_URL =
  '/assets/aistudio/Instructivo_para_el_uso_de_la_plataforma_83cda6aa.pdf';
export const INSTRUCTIVO_FILENAME =
  'Instructivo_uso_plataforma_suspensiones_directoras.pdf';

type DocKey = 'orientaciones' | 'instructivo';

const DOC_META: Record<
  DocKey,
  {
    modalTitle: string;
    modalSubtitle: string;
    url: string;
    filename: string;
    ariaClose: string;
  }
> = {
  orientaciones: {
    modalTitle: 'Orientaciones para Gestionar la Suspensión en la Atención de Niñas y Niños',
    modalSubtitle: 'SLEP del Aconcagua · Jardines Infantiles y Salas Cuna VTF JUNJI (7 páginas)',
    url: ORIENTACIONES_PDF_URL,
    filename: ORIENTACIONES_FILENAME,
    ariaClose: 'Cerrar orientaciones',
  },
  instructivo: {
    modalTitle: 'Instructivo para el Uso de la Plataforma de Suspensiones para Directoras',
    modalSubtitle:
      'SLEP del Aconcagua · Jardines Infantiles y Salas Cuna VTF JUNJI (6 páginas)',
    url: INSTRUCTIVO_PDF_URL,
    filename: INSTRUCTIVO_FILENAME,
    ariaClose: 'Cerrar instructivo',
  },
};

interface OrientacionesSectionProps {
  compact?: boolean;
}

export function OrientacionesSection({ compact = false }: OrientacionesSectionProps) {
  const [activeDoc, setActiveDoc] = useState<DocKey | null>(null);

  useEffect(() => {
    if (!activeDoc) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setActiveDoc(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc]);

  const selectedDocMeta = activeDoc ? DOC_META[activeDoc] : null;

  return (
    <>
      <section
        aria-label="Orientaciones e instructivo oficial"
        className={
          compact
            ? 'bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden'
            : 'w-full max-w-[960px] mx-auto px-4 sm:px-6 lg:px-8 pb-8'
        }
      >
        <div
          className={
            compact
              ? 'contents'
              : 'bg-white border border-slate-200 rounded-2xl shadow-xs divide-y divide-slate-100 overflow-hidden'
          }
        >
          {/* Orientaciones oficiales */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveDoc('orientaciones')}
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

          {/* Instructivo de uso de la plataforma para Directoras */}
          <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug">
                  Instructivo para el Uso de la Plataforma de Suspensiones para Directoras
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Guía paso a paso SLEP Aconcagua (6 páginas) · Ingreso, revisión y subida de
                  planificaciones, rechazo automático fuera de plazo, autorización, evidencias y
                  aviso por correo.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveDoc('instructivo')}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-4 h-4 text-indigo-700 shrink-0" aria-hidden="true" />
                <span>Visualizar</span>
              </button>
              <a
                href={INSTRUCTIVO_PDF_URL}
                download={INSTRUCTIVO_FILENAME}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Descargar PDF</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {selectedDocMeta && (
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
                  {selectedDocMeta.modalTitle}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {selectedDocMeta.modalSubtitle}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={selectedDocMeta.url}
                  download={selectedDocMeta.filename}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Descargar PDF</span>
                  <span className="sm:hidden">PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setActiveDoc(null)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                  aria-label={selectedDocMeta.ariaClose}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0">
              <PdfCanvasViewer
                url={selectedDocMeta.url}
                downloadFilename={selectedDocMeta.filename}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
