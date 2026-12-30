import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Loader2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { formatFileSize } from '../data/gardens';
import type {
  AttachmentKind,
  PlanningModality,
  PlanningReviewResult,
  SuspensionRecord,
} from '../types';
import { countBusinessDaysUntil, reviewPlanningFile } from '../utils/planningReviewer';

export interface PlanningApprovalPayload {
  webApproved: boolean;
  reviewModality: PlanningModality;
  reviewedAt: string;
}

export interface PlanningAutoRejectPayload {
  modality: PlanningModality;
  requiredDays: number;
  businessDaysLeft: number | null;
  detail: string;
}

interface UploadModalProps {
  open: boolean;
  record: SuspensionRecord | null;
  kind: AttachmentKind;
  isDirector?: boolean;
  onAutoRejectPlanning?: (
    recordId: string,
    payload: PlanningAutoRejectPayload,
  ) => Promise<void>;
  onClose: () => void;
  onUpload: (
    recordId: string,
    kind: AttachmentKind,
    file: File,
    planningApproval?: PlanningApprovalPayload,
  ) => Promise<void>;
}

export function UploadModal({
  open,
  record,
  kind,
  isDirector = false,
  onAutoRejectPlanning,
  onClose,
  onUpload,
}: UploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [modality, setModality] = useState<PlanningModality>('B');
  const [reviewing, setReviewing] = useState(false);
  const [reviewResult, setReviewResult] = useState<PlanningReviewResult | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [autoRejected, setAutoRejected] = useState(false);

  const recordId = record?.id;
  useEffect(() => {
    if (!open) return;
    setSelectedFile(null);
    setModality('B');
    setReviewing(false);
    setReviewResult(null);
    setReviewError(null);
    setAutoRejected(false);
  }, [open, recordId, kind]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !reviewing && !submitting) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, reviewing, submitting]);

  if (!open || !record) return null;

  const isPlanning = kind === 'planning';
  const requiredDays = modality === 'A' ? 10 : 5;
  const businessDaysLeft = isPlanning ? countBusinessDaysUntil(record.date) : null;
  const isPastDeadline =
    isPlanning && businessDaysLeft !== null && businessDaysLeft < requiredDays;
  const canSubmit =
    !submitting &&
    !reviewing &&
    Boolean(selectedFile) &&
    (!isPlanning || (Boolean(reviewResult?.approved) && !isPastDeadline));

  const requiredCriteria = reviewResult?.criteria.filter((c) => c.required) ?? [];
  const passedRequiredCount = requiredCriteria.filter((c) => c.status === 'cumple').length;

  function handleFileChange(file: File | null) {
    setSelectedFile(file);
    setReviewResult(null);
    setReviewError(null);
    setAutoRejected(false);
  }

  function handleModalityChange(next: PlanningModality) {
    if (next === modality) return;
    setModality(next);
    setReviewResult(null);
    setReviewError(null);
    setAutoRejected(false);
  }

  async function handleReviewPlanning() {
    if (!record || !selectedFile) return;

    setReviewing(true);
    setReviewError(null);
    setReviewResult(null);
    setAutoRejected(false);

    try {
      const result = await reviewPlanningFile(selectedFile, {
        modality,
        gardenName: record.garden,
        suspensionDate: record.date,
      });
      setReviewResult(result);

      const plazoCriterion = result.criteria.find((c) => c.id === 'plazo_anticipacion');
      if (
        isDirector &&
        onAutoRejectPlanning &&
        plazoCriterion?.status === 'no_cumple' &&
        record.planningAuthorization?.status !== 'autorizada'
      ) {
        const daysLeft = countBusinessDaysUntil(record.date);
        await onAutoRejectPlanning(record.id, {
          modality,
          requiredDays: modality === 'A' ? 10 : 5,
          businessDaysLeft: daysLeft,
          detail: plazoCriterion.detail,
        });
        setAutoRejected(true);
      }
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

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!record || !selectedFile) return;
    if (isPlanning && !reviewResult?.approved) return;

    setSubmitting(true);
    try {
      await onUpload(
        record.id,
        kind,
        selectedFile,
        isPlanning && reviewResult?.approved
          ? {
              webApproved: true,
              reviewModality: reviewResult.modality,
              reviewedAt: reviewResult.reviewedAt,
            }
          : undefined,
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div
        className={`bg-white rounded-2xl border border-slate-200 shadow-xl w-full overflow-hidden flex flex-col max-h-[90vh] ${
          isPlanning ? 'max-w-2xl' : 'max-w-lg'
        }`}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="upload-modal-title" className="font-bold text-base text-slate-900">
              {isPlanning ? 'Revisión y subida de planificación' : 'Subir evidencia'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Establecimiento: <strong className="text-slate-800">{record.garden}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={reviewing || submitting}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {isPlanning && (
              <>
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 leading-relaxed flex items-start gap-2.5">
                  <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    Sube tu planificación en <strong>PDF</strong> o <strong>Word (.docx)</strong> y
                    la página web la analizará directamente en tu navegador para indicarte punto por
                    punto si <strong>cumple</strong> o <strong>no cumple</strong> con las
                    Orientaciones oficiales del{' '}
                    <strong>Servicio Local de Educación Pública de Aconcagua</strong>. Solo podrás
                    guardarla cuando apruebe todos los criterios obligatorios.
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
                        name="planning-modality"
                        value="A"
                        checked={modality === 'A'}
                        onChange={() => handleModalityChange('A')}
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
                        name="planning-modality"
                        value="B"
                        checked={modality === 'B'}
                        onChange={() => handleModalityChange('B')}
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

                {isPastDeadline && isDirector && (
                  <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs text-rose-950 leading-relaxed flex items-start gap-2.5">
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      <strong>Fuera de plazo (Modalidad {modality}):</strong>{' '}
                      {businessDaysLeft !== null && businessDaysLeft >= 0
                        ? `faltan solo ${businessDaysLeft} ${businessDaysLeft === 1 ? 'día hábil' : 'días hábiles'}`
                        : `la fecha ya pasó`}{' '}
                      y se exige un mínimo de <strong>{requiredDays} días hábiles</strong> de
                      anticipación. Al revisar esta planificación, quedará{' '}
                      <strong>rechazada automáticamente y No autorizada</strong>.
                    </p>
                  </div>
                )}
              </>
            )}

            {!isPlanning && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3.5 space-y-2 text-xs text-amber-950">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="font-bold leading-snug">
                    Recordatorio — Checklist de verificación para fiscalización
                  </p>
                </div>
                <p className="leading-relaxed text-amber-900">
                  Recuerda reunir y mantener disponibles los siguientes medios de verificación
                  exigidos por las orientaciones oficiales:
                </p>
                <ul className="space-y-1.5 pl-1 text-amber-950">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Lista de asistencia / participantes firmada (mañana y tarde, con Nombre, RUT, Cargo y Firma).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Planificación de la jornada.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Registro fotográfico (mínimo 5 fotos de distintos momentos).</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Acta de acuerdos o cierre firmada.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>Aviso a las familias y comunidad educativa.</span>
                  </li>
                </ul>
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="upload-file-input"
                className="block text-xs font-semibold text-slate-700"
              >
                {isPlanning
                  ? '2. Seleccionar archivo (PDF o Word .docx con texto)'
                  : 'Seleccionar archivo (PDF, imagen o Word)'}
              </label>
              <input
                id="upload-file-input"
                type="file"
                required
                accept={isPlanning ? '.pdf,.docx' : '.pdf,.doc,.docx,.jpg,.jpeg,.png,.webp'}
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-slate-200 file:text-xs file:font-semibold file:bg-slate-50 file:text-slate-800 hover:file:bg-slate-100 cursor-pointer"
              />
              {selectedFile && (
                <p className="text-xs text-slate-500">
                  Archivo seleccionado: <span className="font-medium">{selectedFile.name}</span>{' '}
                  {selectedFile.size > 0 && `(${formatFileSize(selectedFile.size)})`}
                </p>
              )}
            </div>

            {isPlanning && (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={!selectedFile || reviewing}
                  onClick={() => void handleReviewPlanning()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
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
                          {autoRejected
                            ? 'Planificación rechazada automáticamente — fuera de plazo (No autorizada)'
                            : reviewResult.approved
                              ? 'Planificación visada — cumple con todos los criterios obligatorios'
                              : `No cumple aún (${passedRequiredCount}/${requiredCriteria.length} criterios obligatorios aprobados)`}
                        </p>
                        <p className="text-xs leading-relaxed opacity-90">
                          {reviewResult.summary}
                        </p>
                        {autoRejected ? (
                          <p className="text-xs font-semibold pt-0.5">
                            Como supera los días establecidos de anticipación, el sistema la
                            registró automáticamente como <strong>No autorizada</strong> y no
                            permite subirla.
                          </p>
                        ) : !reviewResult.approved ? (
                          <p className="text-xs font-semibold pt-0.5">
                            Corrige los puntos marcados como &quot;No cumple&quot;, vuelve a elegir
                            el archivo y presiona revisar para habilitar la subida.
                          </p>
                        ) : null}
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
                                <span className="text-xs font-bold text-slate-900">
                                  {c.title}
                                </span>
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
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              disabled={reviewing || submitting}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? 'Guardando...'
                  : isPlanning
                    ? 'Guardar y subir planificación'
                    : 'Guardar archivo'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
