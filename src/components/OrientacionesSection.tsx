import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Eye,
  Info,
  Loader2,
  X,
  XCircle,
} from 'lucide-react';
import { formatFileSize } from '../data/gardens';
import type { PlanningModality, PlanningReviewResult } from '../types';
import { reviewPlanningFile } from '../utils/planningReviewer';
import { PdfCanvasViewer } from './PdfCanvasViewer';

export const ORIENTACIONES_PDF_URL =
  '/assets/aistudio/Orientaciones_Suspension_Jardines_VTF_SLEP_Aconcagua_43efb3c1.pdf';
export const ORIENTACIONES_FILENAME =
  'Orientaciones_Suspension_Jardines_VTF_SLEP_Aconcagua.pdf';

export const INSTRUCTIVO_PDF_URL =
  '/assets/aistudio/Instructivo_para_el_uso_de_la_plataforma_de_suspensiones_6c9c1f3e.pdf';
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
      'SLEP del Aconcagua · Jardines Infantiles y Salas Cuna VTF JUNJI (4 páginas)',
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
  const [reviewerOpen, setReviewerOpen] = useState(false);
  const [modality, setModality] = useState<PlanningModality>('B');
  const [targetDate, setTargetDate] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<PlanningReviewResult | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeDoc && !reviewerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !reviewing) {
        setActiveDoc(null);
        setReviewerOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDoc, reviewerOpen, reviewing]);

  function openReviewer() {
    setSelectedFile(null);
    setReviewResult(null);
    setReviewError(null);
    setReviewerOpen(true);
  }

  async function handleRunReview() {
    if (!selectedFile) return;
    setReviewing(true);
    setReviewResult(null);
    setReviewError(null);
    try {
      const result = await reviewPlanningFile(selectedFile, {
        modality,
        suspensionDate: targetDate || undefined,
      });
      setReviewResult(result);
    } catch (err) {
      setReviewError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo revisar el archivo seleccionado.',
      );
    } finally {
      setReviewing(false);
    }
  }

  const requiredCriteria = reviewResult?.criteria.filter((c) => c.required) ?? [];
  const passedRequiredCount = requiredCriteria.filter((c) => c.status === 'cumple').length;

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
                onClick={openReviewer}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Revisar planificación</span>
              </button>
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
                  Guía paso a paso SLEP Aconcagua (4 páginas) · Ingreso, revisión y subida de
                  planificaciones, estado de autorización y evidencias.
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

      {reviewerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="standalone-reviewer-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div>
                <h2 id="standalone-reviewer-title" className="font-bold text-base text-slate-900">
                  Revisar planificación según orientaciones
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Comprueba punto por punto si un PDF o Word (.docx) cumple los requisitos oficiales.
                </p>
              </div>
              <button
                type="button"
                disabled={reviewing}
                onClick={() => setReviewerOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer"
                aria-label="Cerrar revisor"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold text-slate-700">
                  Modalidad de la jornada
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      modality === 'A'
                        ? 'border-sky-500 bg-sky-50/70 ring-1 ring-sky-500/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="standalone-modality"
                      checked={modality === 'A'}
                      onChange={() => {
                        setModality('A');
                        setReviewResult(null);
                      }}
                      className="mt-0.5 text-sky-600"
                    />
                    <span className="text-xs leading-snug">
                      <strong className="block text-slate-900">Modalidad A · Fuera del jardín</strong>
                      <span className="text-slate-600">10 días hábiles de anticipación</span>
                    </span>
                  </label>
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      modality === 'B'
                        ? 'border-lime-600 bg-lime-50/70 ring-1 ring-lime-600/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="standalone-modality"
                      checked={modality === 'B'}
                      onChange={() => {
                        setModality('B');
                        setReviewResult(null);
                      }}
                      className="mt-0.5 text-lime-600"
                    />
                    <span className="text-xs leading-snug">
                      <strong className="block text-slate-900">Modalidad B · Dentro del jardín</strong>
                      <span className="text-slate-600">5 días hábiles de anticipación</span>
                    </span>
                  </label>
                </div>
              </fieldset>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="standalone-date-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Fecha de la suspensión (opcional)
                  </label>
                  <input
                    id="standalone-date-input"
                    type="date"
                    value={targetDate}
                    onChange={(e) => {
                      setTargetDate(e.target.value);
                      setReviewResult(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="standalone-file-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Archivo (PDF o Word .docx)
                  </label>
                  <input
                    id="standalone-file-input"
                    type="file"
                    accept=".pdf,.docx"
                    onChange={(e) => {
                      setSelectedFile(e.target.files?.[0] || null);
                      setReviewResult(null);
                      setReviewError(null);
                    }}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-800 hover:file:bg-slate-100 cursor-pointer"
                  />
                </div>
              </div>

              {selectedFile && (
                <p className="text-xs text-slate-500">
                  Archivo: <span className="font-medium text-slate-800">{selectedFile.name}</span>{' '}
                  ({formatFileSize(selectedFile.size)})
                </p>
              )}

              <button
                type="button"
                disabled={!selectedFile || reviewing}
                onClick={() => void handleRunReview()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {reviewing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Analizando planificación...</span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Revisar planificación</span>
                  </>
                )}
              </button>

              {reviewError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-900">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">{reviewError}</p>
                </div>
              )}

              {reviewResult && (
                <div className="space-y-3">
                  <div
                    className={`rounded-xl border px-4 py-3.5 flex items-start gap-3 ${
                      reviewResult.approved
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : 'border-rose-200 bg-rose-50 text-rose-950'
                    }`}
                  >
                    {reviewResult.approved ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-bold leading-snug">
                        {reviewResult.approved
                          ? 'Cumple con todos los criterios obligatorios'
                          : `No cumple aún (${passedRequiredCount}/${requiredCriteria.length} obligatorios aprobados)`}
                      </p>
                      <p className="text-xs leading-relaxed opacity-90">{reviewResult.summary}</p>
                    </div>
                  </div>

                  <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                    {reviewResult.criteria.map((c) => {
                      const isCumple = c.status === 'cumple';
                      const isNoCumple = c.status === 'no_cumple';
                      return (
                        <li
                          key={c.id}
                          className={`p-3.5 flex items-start gap-3 ${
                            isCumple ? 'bg-emerald-50/30' : isNoCumple ? 'bg-rose-50/40' : 'bg-white'
                          }`}
                        >
                          {isCumple ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : isNoCumple ? (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                          ) : (
                            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                          )}
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-900">{c.title}</span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                  isCumple
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isNoCumple
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {isCumple ? 'Cumple' : isNoCumple ? 'No cumple' : 'Informativo'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">{c.detail}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
              <button
                type="button"
                disabled={reviewing}
                onClick={() => setReviewerOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
