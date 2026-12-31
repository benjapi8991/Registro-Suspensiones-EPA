import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Info,
  LogOut,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  formatBalanceNumber,
  formatDateCL,
  getDurationLabel,
  getGardenStats,
  getSuspensionDateStatus,
  LIMITS,
} from '../data/gardens';
import type { AttachmentKind, SuspensionRecord, SuspensionType } from '../types';
import { BrandWordmark, EpaStripe } from './BrandMark';
import { OrientacionesSection } from './OrientacionesSection';
import { TypeLabel } from './TypeLabel';

interface DirectorPortalProps {
  userEmail: string;
  garden: string;
  rbd?: string;
  records: SuspensionRecord[];
  onOpenUpload: (record: SuspensionRecord, kind: AttachmentKind) => void;
  onDownloadFile: (record: SuspensionRecord, kind: AttachmentKind) => void;
  onDeleteFile: (record: SuspensionRecord, kind: AttachmentKind) => void;
  onLogout: () => void;
}

const FILTER_OPTIONS: { value: '' | SuspensionType; label: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'tecnico', label: 'Cap./TTP' },
  { value: 'emergencia', label: 'Emergencia' },
  { value: 'caue', label: 'CAUE' },
];

export function DirectorPortal({
  userEmail,
  garden,
  rbd,
  records,
  onOpenUpload,
  onDownloadFile,
  onDeleteFile,
  onLogout,
}: DirectorPortalProps) {
  const [filter, setFilter] = useState<'' | SuspensionType>('');

  const stats = useMemo(() => getGardenStats(records, garden), [records, garden]);

  const gardenRecords = useMemo(() => {
    return records
      .filter((r) => r.garden === garden && (!filter || r.type === filter))
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [records, garden, filter]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <EpaStripe sticky />

      <header className="sticky top-[7px] z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandWordmark compact />
            <div className="hidden sm:block h-6 w-px bg-slate-200" aria-hidden="true" />
            <span className="font-bold text-sm text-slate-900 truncate font-display">
              {garden}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className="hidden md:inline text-xs font-mono text-slate-500 truncate max-w-[260px]"
              title={userEmail}
            >
              {userEmail}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-indigo-700">
            Portal de Directora · {rbd ? `RBD ${rbd}` : 'Año 2027'}
          </p>
          <h1 className="text-2xl font-bold text-slate-900">{garden}</h1>
        </div>

        {/* Balance Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              Días Cap. / TTP disponibles
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-bold font-mono tabular-nums text-amber-700">
                {formatBalanceNumber(stats.capLeft)}
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                / {LIMITS.tecnico}
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${Math.min(100, (stats.capUsed / LIMITS.tecnico) * 100)}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 mt-2">
              4 días del jardín · 3 días jornadas Servicio Local de Educación Pública de Aconcagua
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">
              Días Emergencia disponibles
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-bold font-mono tabular-nums text-rose-700">
                {formatBalanceNumber(stats.emgLeft)}
              </span>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                / {LIMITS.emergencia}
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-rose-500 transition-all"
                style={{ width: `${Math.min(100, (stats.emgUsed / LIMITS.emergencia) * 100)}%` }}
              />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Registros CAUE</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-bold font-mono tabular-nums text-indigo-700">
                {stats.caueCount}
              </span>
              <span className="text-xs text-slate-500">
                ({formatBalanceNumber(stats.caueDaysUsed)} días acumulados)
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Tope: 1 día completo o 2 medios días/mes
            </p>
          </div>
        </section>

        <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 leading-relaxed">
          <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong>Días de capacitación:</strong> Los jardines infantiles tendrán{' '}
            <strong>4 días</strong> de suspensión por capacitación, ya que{' '}
            <strong>3 de los 7 días</strong> serán utilizados para jornadas que se gestionarán
            desde el <strong>Servicio Local de Educación Pública de Aconcagua</strong>.
          </p>
        </div>

        {/* Records Section */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 className="text-sm font-bold text-slate-900">Suspensiones de tu jardín</h2>
              {gardenRecords.length > 0 && (
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5 text-emerald-800">
                    <span
                      className="w-2.5 h-2.5 rounded-xs bg-emerald-500 border border-emerald-600/30 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Realizadas (
                      {gardenRecords.filter((r) => getSuspensionDateStatus(r.date) === 'past').length}
                      )
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-800">
                    <span
                      className="w-2.5 h-2.5 rounded-xs bg-amber-400 border border-amber-600/30 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Pendientes (
                      {gardenRecords.filter((r) => getSuspensionDateStatus(r.date) !== 'past').length}
                      )
                    </span>
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setFilter(opt.value)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    filter === opt.value
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {gardenRecords.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No hay suspensiones registradas para tu establecimiento con este filtro.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="px-4 py-3">Fecha</th>
                      <th className="px-4 py-3">Tipo y jornada</th>
                      <th className="px-4 py-3">Motivo</th>
                      <th className="px-4 py-3">Planificación</th>
                      <th className="px-4 py-3">Evidencia</th>
                      <th className="px-4 py-3">Autorización</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {gardenRecords.map((r) => {
                      const isCaue = r.type === 'caue';
                      const isEmergencia = r.type === 'emergencia';
                      const dateStatus = getSuspensionDateStatus(r.date);
                      const isPast = dateStatus === 'past';

                      return (
                        <tr
                          key={r.id}
                          className={`border-l-4 transition-colors ${
                            isPast
                              ? 'border-l-emerald-500 bg-emerald-50/55 hover:bg-emerald-50/90'
                              : 'border-l-amber-400 bg-amber-50/60 hover:bg-amber-50'
                          }`}
                        >
                          <td className="px-4 py-3 align-top whitespace-nowrap font-mono tabular-nums text-slate-800">
                            <span>{formatDateCL(r.date)}</span>
                            <span
                              className={`block font-sans text-[11px] font-semibold mt-0.5 ${
                                isPast ? 'text-emerald-700' : 'text-amber-800'
                              }`}
                            >
                              {isPast
                                ? 'Ya pasó'
                                : dateStatus === 'today'
                                  ? 'Hoy · Pendiente'
                                  : 'Pendiente'}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <TypeLabel type={r.type} />
                            <p className="text-xs text-slate-500 mt-0.5">
                              {getDurationLabel(r.duration)}
                            </p>
                          </td>
                          <td className="px-4 py-3 align-top text-slate-700 leading-relaxed max-w-md">
                            {r.reason}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            {isEmergencia || isCaue ? (
                              <span className="text-xs text-slate-400">No requiere</span>
                            ) : r.planning ? (
                              <div className="flex flex-col gap-1">
                                <span
                                  className="text-xs font-medium text-emerald-700 truncate max-w-[160px]"
                                  title={r.planning.name}
                                >
                                  {r.planning.name}
                                </span>
                                <div className="flex items-center gap-3 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => onDownloadFile(r, 'planning')}
                                    className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline cursor-pointer"
                                  >
                                    <Download className="w-3 h-3" aria-hidden="true" />
                                    <span>Descargar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteFile(r, 'planning')}
                                    className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-800 hover:underline cursor-pointer"
                                    title="Eliminar planificación para subir otra"
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                                {r.planning.webApproved ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>
                                      Visada por la página web
                                      {r.planning.reviewModality
                                        ? ` (Mod. ${r.planning.reviewModality})`
                                        : ''}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                    <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>No visada por la página web</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenUpload(r, 'planning')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Subir planificación</span>
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            {r.evidence ? (
                              <div className="flex flex-col gap-1">
                                <span
                                  className="text-xs font-medium text-emerald-700 truncate max-w-[160px]"
                                  title={r.evidence.name}
                                >
                                  {r.evidence.name}
                                </span>
                                <div className="flex items-center gap-3 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => onDownloadFile(r, 'evidence')}
                                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline w-fit cursor-pointer"
                                  >
                                    <Download className="w-3 h-3" aria-hidden="true" />
                                    <span>Descargar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteFile(r, 'evidence')}
                                    className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-800 hover:underline w-fit cursor-pointer"
                                    title="Eliminar evidencia para subir otra"
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenUpload(r, 'evidence')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Subir evidencia</span>
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            {isEmergencia || isCaue ? (
                              <span className="text-xs text-slate-400 whitespace-nowrap">
                                No requiere
                              </span>
                            ) : !r.planning && !r.planningAuthorization ? (
                              <span className="text-xs text-slate-400 whitespace-nowrap">
                                Sin planificación
                              </span>
                            ) : (
                              <div className="flex flex-col gap-1 min-w-[150px] max-w-[210px]">
                                {r.planningAuthorization?.status === 'autorizada' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 w-fit whitespace-nowrap">
                                    <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>Autorizada</span>
                                  </span>
                                ) : r.planningAuthorization?.status === 'no_autorizada' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 w-fit whitespace-nowrap">
                                    <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>No autorizada</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 w-fit whitespace-nowrap">
                                    <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>Pendiente de autorización</span>
                                  </span>
                                )}
                                {r.planningAuthorization?.note && (
                                  <p className="text-[11px] text-slate-600 leading-snug">
                                    {r.planningAuthorization.note}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked List */}
              <div className="md:hidden divide-y divide-slate-200">
                {gardenRecords.map((r) => {
                  const isCaue = r.type === 'caue';
                  const isEmergencia = r.type === 'emergencia';
                  const dateStatus = getSuspensionDateStatus(r.date);
                  const isPast = dateStatus === 'past';

                  return (
                    <article
                      key={r.id}
                      className={`p-4 space-y-3 border-l-4 ${
                        isPast
                          ? 'border-l-emerald-500 bg-emerald-50/55'
                          : 'border-l-amber-400 bg-amber-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-800">
                          {formatDateCL(r.date)} · {getDurationLabel(r.duration)}
                          <span
                            className={`font-sans ml-1.5 ${
                              isPast ? 'text-emerald-700' : 'text-amber-800'
                            }`}
                          >
                            ·{' '}
                            {isPast
                              ? 'Ya pasó'
                              : dateStatus === 'today'
                                ? 'Hoy · Pendiente'
                                : 'Pendiente'}
                          </span>
                        </span>
                        <TypeLabel type={r.type} />
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">{r.reason}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {!isEmergencia && !isCaue && (
                          r.planning ? (
                            <div className="inline-flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onDownloadFile(r, 'planning')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Planificación</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteFile(r, 'planning')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                                aria-label="Eliminar planificación"
                                title="Eliminar planificación"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Eliminar</span>
                              </button>
                              {r.planning.webApproved ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>Visada por la página web</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>No visada por la página web</span>
                                </span>
                              )}

                              <div className="w-full pt-1 flex flex-wrap items-center gap-1.5">
                                {r.planningAuthorization?.status === 'autorizada' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                    <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>Autorizada</span>
                                  </span>
                                ) : r.planningAuthorization?.status === 'no_autorizada' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                    <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>No autorizada</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                    <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>Pendiente de autorización</span>
                                  </span>
                                )}
                                {r.planningAuthorization?.note && (
                                  <p className="w-full text-[11px] text-slate-600 leading-snug">
                                    {r.planningAuthorization.note}
                                  </p>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="w-full flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenUpload(r, 'planning')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-800 text-xs font-semibold cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Subir planificación</span>
                              </button>
                              {r.planningAuthorization?.status === 'no_autorizada' && (
                                <div className="w-full flex flex-col gap-1 pt-0.5">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 w-fit">
                                    <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    <span>No autorizada</span>
                                  </span>
                                  {r.planningAuthorization.note && (
                                    <p className="text-[11px] text-slate-600 leading-snug">
                                      {r.planningAuthorization.note}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        )}
                        {r.evidence ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onDownloadFile(r, 'evidence')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Evidencia</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFile(r, 'evidence')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                              aria-label="Eliminar evidencia"
                              title="Eliminar evidencia"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenUpload(r, 'evidence')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-800 text-xs font-semibold cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Subir evidencia</span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <OrientacionesSection compact />
      </main>
    </div>
  );
}
