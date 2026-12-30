import { useRef, useState } from 'react';
import { FileText, AlertCircle, CheckCircle2, ClipboardCheck, Info, Loader2, RotateCcw, XCircle } from 'lucide-react';
import { formatFileSize, GARDENS } from '../data/gardens';
import type { PlanningModality, PlanningReviewResult } from '../types';
import { reviewPlanningFileDetailed } from '../utils/planningReviewer';

export function PlanningReviewerPanel() {
  const [modality, setModality] = useState<PlanningModality>('B');
  const [selectedGarden, setSelectedGarden] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<PlanningReviewResult | null>(null);
  const [extractedText, setExtractedText] = useState<string>('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const requiredCriteria = reviewResult?.criteria.filter((c) => c.required) ?? [];
  const passedRequiredCount = requiredCriteria.filter((c) => c.status === 'cumple').length;

  function handleReset() {
    setSelectedFile(null);
    setReviewResult(null);
    setExtractedText('');
    setReviewError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleRunReview() {
    if (!selectedFile) return;
    setReviewing(true);
    setReviewResult(null);
    setExtractedText('');
    setReviewError(null);

    try {
      const { result, extractedText: text } = await reviewPlanningFileDetailed(selectedFile, {
        modality,
        gardenName: selectedGarden || undefined,
        suspensionDate: targetDate || undefined,
      });
      setReviewResult(result);
      setExtractedText(text);
    } catch (err) {
      setReviewError(
        err instanceof Error && err.message
          ? err.message
          : 'No se pudo revisar el documento. Verifica que sea un PDF o Word (.docx) con texto legible.',
      );
    } finally {
      setReviewing(false);
    }
  }

  return (
    <section
      aria-label="Revisor de planificaciones"
      className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden max-w-4xl"
    >
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-base sm:text-lg text-slate-900 leading-snug">
              Revisor de planificaciones
            </h1>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Comprueba en segundos si una planificación en PDF o Word (.docx) cumple con las
              Orientaciones oficiales del{' '}
              <strong>Servicio Local de Educación Pública de Aconcagua</strong>.
            </p>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 leading-relaxed flex items-start gap-2.5">
          <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong>Solo revisión y consulta:</strong> este apartado analiza el archivo
            directamente en tu navegador con los mismos criterios que ven las directoras, sin
            guardar el documento ni modificar ningún registro en la plataforma.
          </p>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-700">
            1. Modalidad de la jornada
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
                name="admin-review-modality"
                checked={modality === 'A'}
                onChange={() => {
                  setModality('A');
                  setReviewResult(null);
                  setReviewError(null);
                }}
                className="mt-0.5 text-sky-600 focus:ring-sky-500"
              />
              <span className="text-xs leading-snug">
                <strong className="block text-slate-900">
                  Modalidad A · Fuera del jardín
                </strong>
                <span className="text-slate-600">
                  Salida técnica o autocuidado · 10 días hábiles antes
                </span>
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
                name="admin-review-modality"
                checked={modality === 'B'}
                onChange={() => {
                  setModality('B');
                  setReviewResult(null);
                  setReviewError(null);
                }}
                className="mt-0.5 text-lime-600 focus:ring-lime-600"
              />
              <span className="text-xs leading-snug">
                <strong className="block text-slate-900">
                  Modalidad B · Dentro del jardín
                </strong>
                <span className="text-slate-600">
                  Planificación interna o aniversario · 5 días hábiles antes
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-review-garden"
              className="block text-xs font-semibold text-slate-700"
            >
              2. Jardín Infantil (opcional)
            </label>
            <select
              id="admin-review-garden"
              value={selectedGarden}
              onChange={(e) => {
                setSelectedGarden(e.target.value);
                setReviewResult(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">No validar nombre del jardín</option>
              {GARDENS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-review-date"
              className="block text-xs font-semibold text-slate-700"
            >
              3. Fecha de la suspensión (opcional)
            </label>
            <input
              id="admin-review-date"
              type="date"
              value={targetDate}
              onChange={(e) => {
                setTargetDate(e.target.value);
                setReviewResult(null);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="admin-review-file"
            className="block text-xs font-semibold text-slate-700"
          >
            4. Seleccionar archivo (PDF o Word .docx con texto)
          </label>
          <input
            ref={fileInputRef}
            id="admin-review-file"
            type="file"
            accept=".pdf,.docx"
            onChange={(e) => {
              setSelectedFile(e.target.files?.[0] || null);
              setReviewResult(null);
              setExtractedText('');
              setReviewError(null);
            }}
            className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-800 hover:file:bg-slate-100 cursor-pointer"
          />
          {selectedFile && (
            <p className="text-xs text-slate-500">
              Archivo seleccionado:{' '}
              <span className="font-medium text-slate-800">{selectedFile.name}</span>{' '}
              {selectedFile.size > 0 && `(${formatFileSize(selectedFile.size)})`}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!selectedFile || reviewing}
            onClick={() => void handleRunReview()}
            className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {reviewing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Revisando documento según orientaciones...</span>
              </>
            ) : (
              <>
                <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                <span>
                  {reviewResult
                    ? 'Volver a revisar planificación'
                    : 'Revisar planificación automáticamente'}
                </span>
              </>
            )}
          </button>

          {(selectedFile || reviewResult || reviewError) && (
            <button
              type="button"
              disabled={reviewing}
              onClick={handleReset}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        {reviewError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-900">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{reviewError}</p>
          </div>
        )}

        {reviewResult && (
          <div className="space-y-3 pt-1">
            <div
              className={`rounded-xl border px-4 py-3.5 flex items-start gap-3 ${
                reviewResult.approved
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-rose-200 bg-rose-50 text-rose-950'
              }`}
            >
              {reviewResult.approved ? (
                <CheckCircle2
                  className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              ) : (
                <XCircle
                  className="w-5 h-5 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-bold leading-snug">
                  {reviewResult.approved
                    ? 'Cumple con todos los criterios obligatorios'
                    : `No cumple aún (${passedRequiredCount}/${requiredCriteria.length} criterios obligatorios aprobados)`}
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
                      isCumple
                        ? 'bg-emerald-50/30'
                        : isNoCumple
                          ? 'bg-rose-50/40'
                          : 'bg-white'
                    }`}
                  >
                    {isCumple ? (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : isNoCumple ? (
                      <XCircle
                        className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Info
                        className="w-4 h-4 text-sky-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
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
                          {isCumple
                            ? 'Cumple'
                            : isNoCumple
                              ? 'No cumple'
                              : 'Informativo'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{c.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {extractedText && (
              <details className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden">
                <summary className="px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100/80 cursor-pointer flex items-center gap-2 select-none">
                  <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>
                    Ver texto leído del documento ({extractedText.length.toLocaleString('es-CL')}{' '}
                    caracteres)
                  </span>
                </summary>
                <div className="border-t border-slate-200 bg-white p-3.5 max-h-64 overflow-y-auto">
                  <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-700">
                    {extractedText}
                  </pre>
                </div>
              </details>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
