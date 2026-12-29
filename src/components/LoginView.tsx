import { useState } from 'react';
import { Info } from 'lucide-react';
import { GARDENS } from '../data/gardens';
import { BienvenidasBanner } from './BienvenidasBanner';
import { EpaStripe, LogoCard } from './BrandMark';
import { OrientacionesSection } from './OrientacionesSection';

interface LoginViewProps {
  onGoogleLogin: (requestedGarden?: string) => Promise<void>;
  signingIn: boolean;
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginView({ onGoogleLogin, signingIn }: LoginViewProps) {
  const [directorGarden, setDirectorGarden] = useState('');

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-800">
      <BienvenidasBanner />
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-[960px] bg-white rounded-3xl shadow-xl shadow-slate-900/5 overflow-hidden border border-slate-200/90">
          {/* Barra superior segmentada de 6 colores EPA */}
          <EpaStripe />

          {/* Encabezado con degradado azul a verde lima */}
          <div className="bg-gradient-to-r from-[#2563eb] via-[#0ea5e9] to-[#84cc16] px-6 py-6 sm:px-8 sm:py-7 text-white">
            <div className="flex flex-wrap items-center gap-4">
              <LogoCard variant="slep" size="login" />
              <LogoCard variant="epa" size="login" />

              <div className="flex-1 min-w-[230px]">
                <h1 className="text-2xl sm:text-[1.9rem] font-extrabold tracking-tight leading-tight text-white">
                  Seguimiento de Suspensiones 2027
                </h1>
                <p className="text-sky-50 text-sm sm:text-[15px] mt-1 font-medium">
                  Jardines Infantiles y Salas Cuna VTF — EPA Educación Parvularia
                </p>
              </div>
            </div>
          </div>

          {/* Dos paneles de acceso lado a lado */}
          <div className="p-5 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-stretch">
            {/* Acceso Encargadas */}
            <section className="rounded-2xl border border-blue-200 hover:border-blue-400 p-5 sm:p-6 bg-slate-50/40 flex flex-col justify-between gap-6 transition-colors">
              <div>
                <div
                  className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-extrabold text-lg font-display shadow-xs mb-4"
                  aria-hidden="true"
                >
                  E
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Acceso Encargadas
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600 mt-1.5 leading-relaxed">
                  Acceso completo a los 27 jardines infantiles, registro de suspensiones,
                  CAUE mensual, reportes Excel/PDF, oficios Word, evidencias y gestión de
                  accesos.
                </p>

                <div className="mt-5 rounded-xl border border-blue-100 bg-white px-4 py-3 text-xs text-slate-600 leading-relaxed">
                  Solo cuentas institucionales autorizadas{' '}
                  <span className="font-mono font-semibold text-blue-700">
                    @edu.slepaconcagua.gob.cl
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void onGoogleLogin()}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm shadow-xs transition flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <span className="bg-white rounded-full p-1 flex items-center justify-center">
                  <GoogleIcon />
                </span>
                <span>
                  {signingIn ? 'Ingresando...' : 'Ingresar con Google institucional'}
                </span>
              </button>
            </section>

            {/* Acceso Directora de Jardín */}
            <section className="rounded-2xl border border-indigo-200 hover:border-indigo-400 p-5 sm:p-6 bg-indigo-50/30 flex flex-col justify-between gap-6 transition-colors">
              <div>
                <div
                  className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-extrabold text-lg font-display shadow-xs mb-4"
                  aria-hidden="true"
                >
                  D
                </div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Acceso Directora de Jardín
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600 mt-1.5 leading-relaxed">
                  Visualiza únicamente las suspensiones de tu jardín, tus días
                  disponibles, sube evidencias y tus planificaciones revisadas y visadas
                  según las orientaciones.
                </p>

                <div className="mt-5 space-y-2.5">
                  <label
                    htmlFor="director-garden-select"
                    className="block text-xs font-bold text-slate-700"
                  >
                    Selecciona tu Jardín Infantil
                  </label>
                  <select
                    id="director-garden-select"
                    value={directorGarden}
                    onChange={(e) => setDirectorGarden(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                  >
                    <option value="">-- Selecciona tu jardín --</option>
                    {GARDENS.map((garden) => (
                      <option key={garden} value={garden}>
                        {garden}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Si es tu primera vez ingresando, se enviará una solicitud de acceso a
                    las Encargadas EPA para validar tu correo institucional.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void onGoogleLogin(directorGarden || undefined)}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm shadow-xs transition flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <span className="bg-white rounded-full p-1 flex items-center justify-center">
                  <GoogleIcon />
                </span>
                <span>
                  {signingIn ? 'Ingresando...' : 'Ingresar como Directora'}
                </span>
              </button>
            </section>
          </div>

          <div className="px-5 pb-5 sm:px-8 sm:pb-6">
            <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 leading-relaxed">
              <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong>Importante:</strong> Los jardines infantiles tendrán{' '}
                <strong>4 días</strong> de suspensión por capacitación, ya que{' '}
                <strong>3 de los 7 días</strong> serán utilizados para jornadas que se
                gestionarán desde el{' '}
                <strong>Servicio Local de Educación Pública de Aconcagua</strong>.
              </p>
            </div>
          </div>
        </div>
      </main>
      <OrientacionesSection />
    </div>
  );
}
