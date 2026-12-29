import { useState } from 'react';

export const SLEP_LOGO_SRC =
  '/assets/aistudio/Logo_slep_aconcagua_letras_negras_735ee865.png';
export const EPA_LOGO_SRC = '/assets/aistudio/Logo_EPA_63db0c91.png';

export function EpaStripe({ sticky = false }: { sticky?: boolean }) {
  return (
    <div
      className={`epa-stripe ${sticky ? 'sticky top-0 z-40' : ''}`}
      aria-hidden="true"
    >
      <div className="bg-[#facc15]" />
      <div className="bg-[#2563eb]" />
      <div className="bg-[#ef4444]" />
      <div className="bg-[#84cc16]" />
      <div className="bg-[#f472b6]" />
      <div className="bg-[#06b6d4]" />
    </div>
  );
}

interface LogoCardProps {
  variant: 'slep' | 'epa';
  size?: 'compact' | 'login';
}

export function LogoCard({ variant, size = 'compact' }: LogoCardProps) {
  const [failed, setFailed] = useState(false);

  const isLogin = size === 'login';
  const boxClass = isLogin
    ? 'bg-white rounded-2xl shadow-sm flex items-center justify-center shrink-0 overflow-hidden ' +
      (variant === 'slep' ? 'h-16 px-3.5' : 'h-16 w-[84px] px-1.5')
    : 'bg-white rounded-lg border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden ' +
      (variant === 'slep' ? 'h-10 px-2' : 'h-10 w-12 px-1');

  if (variant === 'slep') {
    return (
      <div className={boxClass}>
        {!failed ? (
          <img
            src={SLEP_LOGO_SRC}
            alt="SLEP Aconcagua"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={isLogin ? 'h-12 w-auto object-contain' : 'h-7 w-auto object-contain'}
          />
        ) : (
          <div className="flex flex-col items-center leading-tight text-slate-900">
            <span className="text-[9px] font-bold tracking-[0.14em] text-slate-500">
              SLEP
            </span>
            <span
              className={`font-extrabold tracking-tight font-display ${
                isLogin ? 'text-sm' : 'text-[10px]'
              }`}
            >
              ACONCAGUA
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={boxClass}>
      {!failed ? (
        <img
          src={EPA_LOGO_SRC}
          alt="EPA Educación Parvularia"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={
            isLogin
              ? 'h-[76px] w-[76px] object-contain'
              : 'h-11 w-11 object-contain'
          }
        />
      ) : (
        <div className="flex flex-col items-center leading-tight">
          <span
            className={`font-extrabold tracking-tight font-display ${
              isLogin ? 'text-base' : 'text-xs'
            }`}
          >
            <span className="text-[#2563eb]">E</span>
            <span className="text-[#ef4444]">P</span>
            <span className="text-[#65a30d]">A</span>
          </span>
          <span className="text-[8px] font-bold tracking-[0.08em] text-slate-600">
            PARVULARIA
          </span>
        </div>
      )}
    </div>
  );
}

export function BrandWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <LogoCard variant="slep" size={compact ? 'compact' : 'login'} />
      <LogoCard variant="epa" size={compact ? 'compact' : 'login'} />
    </div>
  );
}
