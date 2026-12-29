import { useState, type FormEvent } from 'react';
import { Clock, LogOut, RefreshCw, Send } from 'lucide-react';
import { GARDENS } from '../data/gardens';
import type { AccessRequestDoc } from '../types';
import { EpaStripe, LogoCard } from './BrandMark';
import { OrientacionesSection } from './OrientacionesSection';

interface PendingAccessViewProps {
  userEmail: string;
  userName: string;
  accessRequest: AccessRequestDoc | null;
  onSubmitRequest: (gardenName: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}

export function PendingAccessView({
  userEmail,
  userName,
  accessRequest,
  onSubmitRequest,
  onRefresh,
  onLogout,
}: PendingAccessViewProps) {
  const [selectedGarden, setSelectedGarden] = useState(
    accessRequest?.requestedGardenName || '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedGarden) return;
    setSubmitting(true);
    try {
      await onSubmitRequest(selectedGarden);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  const isPending = accessRequest?.status === 'pending';
  const isRejected = accessRequest?.status === 'rejected';

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900">
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-xl bg-white rounded-3xl shadow-xl shadow-slate-900/5 border border-slate-200 overflow-hidden">
          <EpaStripe />

          <div className="bg-gradient-to-r from-[#2563eb] via-[#0ea5e9] to-[#84cc16] px-6 py-5 text-white flex items-center gap-3">
            <LogoCard variant="slep" size="compact" />
            <LogoCard variant="epa" size="compact" />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight truncate">
                Activación de cuenta
              </h1>
              <p className="text-xs text-sky-50 truncate">{userEmail}</p>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {isPending ? (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h2 className="font-bold text-base text-slate-900">
                      Solicitud enviada — En espera de aprobación
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Hola <strong>{userName || userEmail}</strong>, tu correo institucional
                      fue verificado correctamente. Solicitaste acceso para{' '}
                      <strong>{accessRequest.requestedGardenName}</strong>.
                    </p>
                    <p className="text-xs text-slate-500">
                      Cuando una Encargada EPA apruebe tu solicitud en Gestión de Accesos,
                      pulsa «Actualizar estado» para entrar.
                    </p>
                  </div>
                </div>
              </div>
            ) : isRejected ? (
              <div className="space-y-2">
                <h2 className="font-bold text-base text-rose-800">
                  Solicitud no autorizada
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Tu solicitud de acceso fue rechazada. Si crees que se trata de un error,
                  comunícate con el equipo EPA SLEP Aconcagua.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1">
                  <h2 className="font-bold text-base text-slate-900">
                    Selecciona tu jardín para solicitar acceso
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Tu cuenta institucional{' '}
                    <span className="font-mono text-xs font-semibold text-slate-800">
                      {userEmail}
                    </span>{' '}
                    está verificada, pero aún no tiene un establecimiento asignado.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pending-garden-select"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Jardín Infantil o Sala Cuna
                  </label>
                  <select
                    id="pending-garden-select"
                    required
                    value={selectedGarden}
                    onChange={(e) => setSelectedGarden(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">-- Selecciona tu jardín --</option>
                    {GARDENS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !selectedGarden}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {submitting ? 'Enviando solicitud...' : 'Enviar solicitud a Encargadas'}
                  </span>
                </button>
              </form>
            )}

            <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void handleRefresh()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Actualizar estado</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        </div>
      </main>
      <OrientacionesSection />
    </div>
  );
}
