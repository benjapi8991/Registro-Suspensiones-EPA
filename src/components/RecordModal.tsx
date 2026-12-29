import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import {
  formatBalanceNumber,
  GARDENS,
  getCaueMonthlyDaysUsed,
  getDayValue,
  getGardenStats,
  LIMITS,
} from '../data/gardens';
import type { SuspensionDuration, SuspensionRecord, SuspensionType } from '../types';

export interface RecordFormValues {
  id?: string;
  garden: string;
  rbd: string;
  date: string;
  date2: string;
  duration: SuspensionDuration;
  type: SuspensionType;
  reason: string;
}

interface RecordModalProps {
  open: boolean;
  editingRecord: SuspensionRecord | null;
  preselectedGarden: string;
  records: SuspensionRecord[];
  rbds: Record<string, string>;
  onClose: () => void;
  onSave: (values: RecordFormValues) => void;
}

export function RecordModal({
  open,
  editingRecord,
  preselectedGarden,
  records,
  rbds,
  onClose,
  onSave,
}: RecordModalProps) {
  const [garden, setGarden] = useState('');
  const [rbd, setRbd] = useState('');
  const [type, setType] = useState<SuspensionType>('emergencia');
  const [duration, setDuration] = useState<SuspensionDuration>('completo');
  const [date, setDate] = useState('');
  const [date2, setDate2] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingRecord) {
      setGarden(editingRecord.garden);
      setRbd(editingRecord.rbd || rbds[editingRecord.garden] || '');
      setType(editingRecord.type);
      setDuration(editingRecord.duration);
      setDate(editingRecord.date);
      setDate2('');
      setReason(editingRecord.reason);
    } else {
      const today = new Date().toISOString().split('T')[0];
      setGarden(preselectedGarden || '');
      setRbd(preselectedGarden ? rbds[preselectedGarden] || '' : '');
      setType('emergencia');
      setDuration('completo');
      setDate(today);
      setDate2('');
      setReason('');
    }
  }, [open, editingRecord, preselectedGarden, rbds]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const showSecondDate = type === 'caue' && duration === 'medio' && !editingRecord;

  const quotaWarning = useMemo(() => {
    if (!garden) return null;
    const requestedDays = getDayValue(duration) + (showSecondDate && date2 ? 0.5 : 0);

    if (type === 'caue') {
      const usedThisMonth = getCaueMonthlyDaysUsed(records, garden, date, editingRecord?.id);
      if (usedThisMonth + requestedDays > LIMITS.caueMonthlyDays) {
        return `Este jardín ya suma ${formatBalanceNumber(usedThisMonth)} día(s) CAUE en ese mes. Al guardar excederá el límite mensual de 1 día completo (o 2 medios días).`;
      }
      return null;
    }

    const filteredWithoutEditing = editingRecord
      ? records.filter((r) => r.id !== editingRecord.id)
      : records;
    const stats = getGardenStats(filteredWithoutEditing, garden);

    if (type === 'tecnico' && stats.capUsed + requestedDays > LIMITS.tecnico) {
      return `Este jardín ya ha utilizado ${formatBalanceNumber(stats.capUsed)} de ${LIMITS.tecnico} días Cap./TTP anuales.`;
    }
    if (type === 'emergencia' && stats.emgUsed + requestedDays > LIMITS.emergencia) {
      return `Este jardín ya ha utilizado ${formatBalanceNumber(stats.emgUsed)} de ${LIMITS.emergencia} días de Emergencia anuales.`;
    }
    return null;
  }, [garden, type, duration, date, date2, showSecondDate, records, editingRecord]);

  if (!open) return null;

  function handleGardenChange(value: string) {
    setGarden(value);
    setRbd(rbds[value] || '');
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!garden || !date || !reason.trim()) return;
    onSave({
      id: editingRecord?.id,
      garden,
      rbd: rbd.trim(),
      date,
      date2: showSecondDate ? date2 : '',
      duration,
      type,
      reason: reason.trim(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="record-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <h2 id="record-modal-title" className="font-bold text-base text-slate-900">
            {editingRecord ? 'Editar suspensión' : 'Registrar suspensión'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6 overflow-y-auto flex-1">
          {/* 1. Jardín */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-900">1. Jardín infantil</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="record-garden" className="block text-xs font-medium text-slate-600">
                  Establecimiento
                </label>
                <select
                  id="record-garden"
                  required
                  value={garden}
                  onChange={(e) => handleGardenChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Selecciona un establecimiento...</option>
                  {GARDENS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="record-rbd" className="block text-xs font-medium text-slate-600">
                  RBD (Oficio)
                </label>
                <input
                  id="record-rbd"
                  type="text"
                  value={rbd}
                  onChange={(e) => setRbd(e.target.value)}
                  placeholder="Ej: 33669"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>

          {/* 2. Tipo y jornada */}
          <div className="space-y-3 pt-5 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-900">
              2. Tipo de suspensión y jornada
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="record-type" className="block text-xs font-medium text-slate-600">
                  Tipo de suspensión
                </label>
                <select
                  id="record-type"
                  required
                  value={type}
                  onChange={(e) => setType(e.target.value as SuspensionType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="tecnico">Trabajo Técnico Pedagógico / Capacitación</option>
                  <option value="emergencia">Emergencia</option>
                  <option value="caue">CAUE</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="record-duration" className="block text-xs font-medium text-slate-600">
                  Jornada
                </label>
                <select
                  id="record-duration"
                  required
                  value={duration}
                  onChange={(e) => setDuration(e.target.value as SuspensionDuration)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="completo">Día completo (1 día)</option>
                  <option value="medio">Medio día (0.5 días)</option>
                </select>
              </div>
            </div>

            {type === 'tecnico' && (
              <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-950 leading-relaxed">
                <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Los jardines tendrán <strong>4 días</strong> de suspensión por capacitación,
                  ya que <strong>3 de los 7 días</strong> serán utilizados para jornadas
                  gestionadas desde el{' '}
                  <strong>Servicio Local de Educación Pública de Aconcagua</strong>.
                </span>
              </div>
            )}

            {type === 'caue' && (
              <div className="flex items-start gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-900 leading-relaxed">
                <Info className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  En CAUE el tope es de <strong>1 día completo</strong> o{' '}
                  <strong>2 medios días al mes</strong> por jardín. Las suspensiones CAUE no
                  generan Oficio Word.
                </span>
              </div>
            )}

            {quotaWarning && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 leading-relaxed">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{quotaWarning}</span>
              </div>
            )}
          </div>

          {/* 3. Fechas */}
          <div className="space-y-3 pt-5 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-900">3. Fechas de la suspensión</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className={showSecondDate ? 'space-y-1' : 'sm:col-span-2 space-y-1'}>
                <label htmlFor="record-date" className="block text-xs font-medium text-slate-600">
                  Fecha principal
                </label>
                <input
                  id="record-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {showSecondDate && (
                <div className="space-y-1">
                  <label htmlFor="record-date-2" className="block text-xs font-medium text-indigo-800">
                    Fecha 2 — 2° medio día (opcional)
                  </label>
                  <input
                    id="record-date-2"
                    type="date"
                    value={date2}
                    onChange={(e) => setDate2(e.target.value)}
                    className="w-full rounded-lg border border-indigo-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              )}
            </div>
            {showSecondDate && (
              <p className="text-xs text-slate-500">
                Si completas la segunda fecha, se guardarán 2 registros independientes de
                medio día CAUE.
              </p>
            )}
          </div>

          {/* 4. Motivo */}
          <div className="space-y-2 pt-5 border-t border-slate-100">
            <h3 className="text-xs font-bold text-slate-900">4. Observación o motivo</h3>
            <label htmlFor="record-reason" className="sr-only">
              Detalle de la suspensión
            </label>
            <textarea
              id="record-reason"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej: Suspensión por corte de suministro de agua potable en el sector."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-xs text-slate-500">
              Este texto se incluirá en el reporte Excel/PDF y en el Oficio Word (excepto
              CAUE).
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {editingRecord ? 'Guardar cambios' : 'Guardar registro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
