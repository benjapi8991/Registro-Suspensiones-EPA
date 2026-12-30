import { useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, X } from 'lucide-react';
import { formatDateCL } from '../data/gardens';
import type { AttachmentKind } from '../types';

export const DIRECTOR_NOTICE_EMAILS = [
  'fernanda.toro@slepaconcagua.gob.cl',
  'primera.infancia@edu.slepaconcagua.gob.cl',
] as const;

interface EmailReminderModalProps {
  open: boolean;
  kind: AttachmentKind;
  gardenName: string;
  recordDate: string;
  fileName: string;
  onClose: () => void;
}

export function EmailReminderModal({
  open,
  kind,
  gardenName,
  recordDate,
  fileName,
  onClose,
}: EmailReminderModalProps) {
  const [copiedField, setCopiedField] = useState<'emails' | 'message' | null>(null);

  if (!open) return null;

  const isPlanning = kind === 'planning';
  const docLabel = isPlanning ? 'planificación' : 'evidencia';
  const docLabelCapital = isPlanning ? 'Planificación' : 'Evidencia';
  const formattedDate = formatDateCL(recordDate);
  const emailsJoined = DIRECTOR_NOTICE_EMAILS.join(', ');

  const subject = `Aviso de subida de ${docLabel} — ${gardenName} (${formattedDate})`;
  const messageBody = [
    'Estimadas,',
    '',
    `Informo que ya se subió la ${docLabel} correspondiente a la suspensión del día ${formattedDate} en la plataforma de Seguimiento de Suspensiones 2027.`,
    '',
    `- Jardín Infantil: ${gardenName}`,
    `- Fecha de suspensión: ${formattedDate}`,
    `- Documento subido: ${fileName}`,
    '',
    'Quedo atenta a su confirmación.',
    'Saludos cordiales.',
  ].join('\n');

  const mailtoHref = `mailto:${DIRECTOR_NOTICE_EMAILS.join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(messageBody)}`;

  async function copyText(text: string, field: 'emails' | 'message') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } catch {
      // Fallback for restricted clipboard environments
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedField(field);
        window.setTimeout(() => {
          setCopiedField((prev) => (prev === field ? null : prev));
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-reminder-title"
    >
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="email-reminder-title"
                className="font-bold text-base text-slate-900 leading-snug"
              >
                {docLabelCapital} subida correctamente
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {gardenName} · {formattedDate} · {fileName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar recordatorio"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-amber-950 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs sm:text-sm font-semibold leading-snug">
                Recordatorio importante: debes dar aviso por correo electrónico que se subió esta{' '}
                {docLabel} a los siguientes correos:
              </p>
            </div>

            <ul className="space-y-1.5 pl-6">
              {DIRECTOR_NOTICE_EMAILS.map((email) => (
                <li
                  key={email}
                  className="text-xs sm:text-sm font-mono font-semibold text-amber-900 break-all"
                >
                  {email}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyText(emailsJoined, 'emails')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
            >
              {copiedField === 'emails' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Correos copiados</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Copiar correos</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void copyText(messageBody, 'message')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
            >
              {copiedField === 'message' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Mensaje copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Copiar mensaje de aviso</span>
                </>
              )}
            </button>

            <a
              href={mailtoHref}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-800 transition-colors"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Abrir en correo</span>
            </a>
          </div>

          <div className="pt-2 border-t border-slate-100 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
