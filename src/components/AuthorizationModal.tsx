import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, X, XCircle } from 'lucide-react';
import { formatDateCL } from '../data/gardens';
import type { PlanningAuthorizationStatus, SuspensionRecord } from '../types';

interface AuthorizationModalProps {
  open: boolean;
  record: SuspensionRecord | null;
  initialStatus?: PlanningAuthorizationStatus;
  onClose: () => void;
  onSave: (
    recordId: string,
    status: PlanningAuthorizationStatus,
    note: string,
  ) => Promise<void>;
}

export function AuthorizationModal({
  open,
  record,
  initialStatus,
  onClose,
  onSave,
}: AuthorizationModalProps) {
  const [status, setStatus] = useState<PlanningAuthorizationStatus>('autorizada');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !record) return;
    setStatus(
      initialStatus || record.planningAuthorization?.status || 'autorizada',
    );
    setNote(record.planningAuthorization?.note || '');
    setSaving(false);
  }, [open, record, initialStatus]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving]);

  if (!open || !record) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!record) return;
    setSaving(true);
    try {
      await onSave(record.id, status, note.trim().slice(0, 500));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="auth-modal-title"
                className="font-bold text-base text-slate-900 leading-snug"
              >
                Autorización de planificación
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {record.garden} · {formatDateCL(record.date)}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 transition-colors cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {record.planning?.name && (
            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 truncate">
              Archivo: <strong className="text-slate-800">{record.planning.name}</strong>
            </p>
          )}

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-slate-700">
              Decisión de la Encargada
            </legend>
            <div className="grid grid-cols-2 gap-2.5">
              <label
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  status === 'autorizada'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500/30'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="planning-authorization-status"
                  value="autorizada"
                  checked={status === 'autorizada'}
                  onChange={() => setStatus('autorizada')}
                  className="sr-only"
                />
                <CheckCircle2
                  className={`w-4 h-4 shrink-0 ${
                    status === 'autorizada' ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>Autorizada</span>
              </label>

              <label
                className={`flex items-center justify-center gap-2 p-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  status === 'no_autorizada'
                    ? 'border-rose-500 bg-rose-50 text-rose-900 ring-1 ring-rose-500/30'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="planning-authorization-status"
                  value="no_autorizada"
                  checked={status === 'no_autorizada'}
                  onChange={() => setStatus('no_autorizada')}
                  className="sr-only"
                />
                <XCircle
                  className={`w-4 h-4 shrink-0 ${
                    status === 'no_autorizada' ? 'text-rose-600' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span>No autorizada</span>
              </label>
            </div>
          </fieldset>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-note-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Observación para la directora (opcional)
            </label>
            <textarea
              id="auth-note-input"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                status === 'no_autorizada'
                  ? 'Indica qué debe corregir la directora antes de volver a subir...'
                  : 'Agrega una indicación o comentario opcional...'
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 resize-none"
            />
            <p className="text-[11px] text-slate-400 text-right">
              {note.length}/500
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                status === 'autorizada'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-rose-700 hover:bg-rose-800'
              }`}
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>
                {saving
                  ? 'Guardando...'
                  : status === 'autorizada'
                    ? 'Guardar: Autorizada'
                    : 'Guardar: No autorizada'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
