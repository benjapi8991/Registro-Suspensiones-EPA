import bannerBg from '../assets/images/bienvenidas_banner_bg_1798547206317.jpg';

const SLEP_LOGO_URL = '/assets/aistudio/Logo_slep_aconcagua_letras_negras_735ee865.png';
const EPA_LOGO_URL = '/assets/aistudio/Logo_EPA_63db0c91.png';

export function BienvenidasBanner() {
  return (
    <section
      aria-label="Bienvenidas — Seguimiento de suspensiones"
      className="relative w-full overflow-hidden border-b-4 border-[#1b6080] bg-[#cdecf9]"
    >
      {/* Background artwork with smiling educator on the far right */}
      <img
        src={bannerBg}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-[88%_28%] sm:object-[92%_28%] select-none pointer-events-none"
      />

      {/* Subtle translucent center veil on very small screens for guaranteed contrast */}
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#d8f1fc]/35 via-[#e9f7fe]/45 to-transparent sm:from-transparent sm:via-transparent sm:to-transparent pointer-events-none"
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 py-5 sm:py-7 min-h-[170px] sm:min-h-[210px] lg:min-h-[235px] flex flex-col justify-between">
        {/* Top row: official SLEP & EPA logos */}
        <div className="flex items-start justify-between gap-4">
          <div className="bg-white/80 backdrop-blur-[2px] rounded-xl px-2.5 py-1.5 shadow-xs border border-white/80">
            <img
              src={SLEP_LOGO_URL}
              alt="Servicio Local de Educación Pública de Aconcagua"
              className="h-8 sm:h-10 lg:h-11 w-auto object-contain"
            />
          </div>

          <div className="bg-white/80 backdrop-blur-[2px] rounded-xl px-2.5 py-1.5 shadow-xs border border-white/80 sm:mr-32 md:mr-44 lg:mr-52">
            <img
              src={EPA_LOGO_URL}
              alt="EPA Educación Parvularia"
              className="h-9 sm:h-11 lg:h-12 w-auto object-contain"
            />
          </div>
        </div>

        {/* Center headline: Bienvenidas + Seguimiento de suspensiones */}
        <div className="flex-1 flex flex-col items-center justify-center text-center py-2 sm:py-3 sm:pr-28 md:pr-44 lg:pr-52">
          <p className="welcome-title text-5xl sm:text-6xl lg:text-[4.5rem] font-semibold tracking-wide leading-none select-none">
            Bienvenidas
          </p>
          <div className="mt-2.5 sm:mt-3 inline-flex items-center rounded-full bg-white/95 px-5 sm:px-7 py-1.5 sm:py-2 shadow-sm border border-sky-100">
            <span className="font-welcome text-base sm:text-xl lg:text-2xl font-semibold text-slate-700 tracking-tight leading-snug">
              Seguimiento de suspensiones
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
