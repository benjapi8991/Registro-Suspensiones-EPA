import { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  Save,
  Search,
} from 'lucide-react';
import { GARDENS, getGardenStats } from '../data/gardens';
import type { SuspensionRecord } from '../types';

interface GardenRbdPanelProps {
  rbds: Record<string, string>;
  records: SuspensionRecord[];
  canEdit: boolean;
  onSelectGarden: (gardenName: string) => void;
  onSaveRbd: (gardenName: string, rbd: string) => Promise<void>;
  onSaveRbdsBatch: (entries: Array<{ gardenName: string; rbd: string }>) => Promise<void>;
}

type RbdFilter = 'all' | 'missing' | 'registered';

export function GardenRbdPanel({
  rbds,
  records,
  canEdit,
  onSelectGarden,
  onSaveRbd,
  onSaveRbdsBatch,
}: GardenRbdPanelProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RbdFilter>('all');
  const [savingGarden, setSavingGarden] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);

  function getCurrentValue(garden: string): string {
    return garden in drafts ? drafts[garden] : rbds[garden] ?? '';
  }

  function isDirty(garden: string): boolean {
    const saved = (rbds[garden] ?? '').trim();
    const current = getCurrentValue(garden).trim();
    return current !== saved;
  }

  const dirtyEntries = useMemo(() => {
    return GARDENS.filter((g) => {
      const saved = (rbds[g] ?? '').trim();
      const current = (g in drafts ? drafts[g] : rbds[g] ?? '').trim();
      return current !== saved;
    }).map((gardenName) => ({
      gardenName,
      rbd: (gardenName in drafts ? drafts[gardenName] : rbds[gardenName] ?? '').trim(),
    }));
  }, [drafts, rbds]);

  const registeredCount = useMemo(
    () => GARDENS.filter((g) => Boolean((rbds[g] ?? '').trim())).length,
    [rbds],
  );
  const missingCount = GARDENS.length - registeredCount;

  const filteredGardens = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GARDENS.map((garden, idx) => ({ garden, index: idx + 1 })).filter(
      ({ garden }) => {
        const savedRbd = (rbds[garden] ?? '').trim();
        const currentRbd = (garden in drafts ? drafts[garden] : savedRbd).trim();
        if (statusFilter === 'missing' && savedRbd) return false;
        if (statusFilter === 'registered' && !savedRbd) return false;
        if (q) {
          return (
            garden.toLowerCase().includes(q) ||
            savedRbd.toLowerCase().includes(q) ||
            currentRbd.toLowerCase().includes(q)
          );
        }
        return true;
      },
    );
  }, [search, statusFilter, rbds, drafts]);

  function handleInputChange(garden: string, value: string) {
    // Allow digits, hyphens, spaces, and alphanumeric suffixes up to 20 chars
    const sanitized = value.slice(0, 20);
    const saved = (rbds[garden] ?? '').trim();
    setDrafts((prev) => {
      const next = { ...prev };
      if (sanitized.trim() === saved) {
        delete next[garden];
      } else {
        next[garden] = sanitized;
      }
      return next;
    });
  }

  async function handleSaveSingle(garden: string) {
    if (!canEdit || savingBatch || savingGarden) return;
    const nextValue = getCurrentValue(garden).trim();
    setSavingGarden(garden);
    try {
      await onSaveRbd(garden, nextValue);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[garden];
        return next;
      });
    } finally {
      setSavingGarden(null);
    }
  }

  async function handleSaveAll() {
    if (!canEdit || dirtyEntries.length === 0 || savingBatch || savingGarden) return;
    setSavingBatch(true);
    try {
      await onSaveRbdsBatch(dirtyEntries);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const entry of dirtyEntries) {
          delete next[entry.gardenName];
        }
        return next;
      });
    } finally {
      setSavingBatch(false);
    }
  }

  function handleDiscardAll() {
    setDrafts({});
  }

  return (
    <section className="space-y-5" aria-label="Registro de RBD de jardines infantiles">
      {/* Header Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total establecimientos</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {GARDENS.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Jardines Infantiles y Salas Cuna VTF
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Con RBD registrado</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {registeredCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Guardados en la plataforma
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Pendientes sin RBD</p>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {missingCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {missingCount === 0
              ? 'Todos los establecimientos completos'
              : 'Disponibles para completar'}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar jardín infantil o RBD..."
              className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <select
            aria-label="Filtrar por estado de RBD"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as RbdFilter)}
            className="sm:w-48 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">Todos ({GARDENS.length})</option>
            <option value="missing">Sin RBD ({missingCount})</option>
            <option value="registered">Con RBD ({registeredCount})</option>
          </select>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {dirtyEntries.length > 0 && (
              <button
                type="button"
                onClick={handleDiscardAll}
                disabled={savingBatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Descartar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={dirtyEntries.length === 0 || savingBatch || Boolean(savingGarden)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              {savingBatch ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {dirtyEntries.length > 0
                  ? `Guardar cambios (${dirtyEntries.length})`
                  : 'Sin cambios pendientes'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Main Table of All 27 Gardens */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">
              Listado completo de jardines infantiles y RBD
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {filteredGardens.length} de {GARDENS.length} establecimientos
          </span>
        </div>

        {filteredGardens.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No se encontraron jardines infantiles con ese filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pl-5 pr-2 w-12">#</th>
                  <th className="py-3 px-3">Jardín Infantil / Sala Cuna</th>
                  <th className="py-3 px-3 w-48 sm:w-56">RBD</th>
                  <th className="py-3 px-3 w-40">Estado</th>
                  <th className="py-3 pl-3 pr-5 text-right w-40">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredGardens.map(({ garden, index }) => {
                  const stats = getGardenStats(records, garden);
                  const savedValue = (rbds[garden] ?? '').trim();
                  const currentValue = getCurrentValue(garden);
                  const dirty = isDirty(garden);
                  const isSavingRow = savingGarden === garden;

                  return (
                    <tr
                      key={garden}
                      className={`transition-colors ${
                        dirty ? 'bg-amber-50/40' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3 pl-5 pr-2 font-mono tabular-nums text-xs text-slate-400">
                        {index}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => onSelectGarden(garden)}
                          className="text-left font-semibold text-slate-900 hover:text-blue-700 transition-colors cursor-pointer"
                        >
                          {garden}
                        </button>
                        <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          {stats.total} {stats.total === 1 ? 'suspensión' : 'suspensiones'}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        {canEdit ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={20}
                            aria-label={`RBD de ${garden}`}
                            value={currentValue}
                            onChange={(e) => handleInputChange(garden, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && dirty) {
                                e.preventDefault();
                                void handleSaveSingle(garden);
                              }
                            }}
                            placeholder="Ingresar RBD"
                            className={`w-full rounded-lg border px-3 py-1.5 font-mono tabular-nums text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                              dirty
                                ? 'border-amber-400 bg-white focus:ring-amber-500'
                                : 'border-slate-200 bg-white focus:ring-blue-600'
                            }`}
                          />
                        ) : (
                          <span className="font-mono tabular-nums text-sm text-slate-700">
                            {savedValue || 'Sin RBD'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {dirty ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Sin guardar</span>
                          </span>
                        ) : savedValue ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Registrado</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 whitespace-nowrap">
                            <span>Pendiente</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() => void handleSaveSingle(garden)}
                            disabled={!dirty || isSavingRow || savingBatch}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                              dirty
                                ? 'bg-blue-700 hover:bg-blue-800 text-white cursor-pointer'
                                : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            {isSavingRow ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : dirty ? (
                              <Save className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{dirty ? 'Guardar' : 'Guardado'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectGarden(garden)}
                            className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                          >
                            Ver registros
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {canEdit && dirtyEntries.length > 0 && (
          <div className="px-5 py-3.5 border-t border-amber-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-amber-900">
              Tienes {dirtyEntries.length}{' '}
              {dirtyEntries.length === 1
                ? 'RBD con cambios sin guardar.'
                : 'RBD con cambios sin guardar.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDiscardAll}
                disabled={savingBatch}
                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-xs font-semibold text-amber-900 transition-colors cursor-pointer"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAll()}
                disabled={savingBatch || Boolean(savingGarden)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingBatch ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Guardar todos ({dirtyEntries.length})</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
