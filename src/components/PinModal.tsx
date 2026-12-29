import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';

interface PinModalProps {
  open: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  onSave: (newPin: string) => Promise<void>;
}

export function PinModal({ open, title, subtitle, onClose, onSave }: PinModalProps) {
  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPin1('');
    setPin2('');
    setError('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned1 = pin1.trim();
    const cleaned2 = pin2.trim();

    if (cleaned1.length < 4) {
      setError('La clave debe tener al menos 4 caracteres.');
      return;
    }
    if (cleaned1 !== cleaned2) {
      setError('Las claves ingresadas no coinciden.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave(cleaned1);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="pin-modal-title" className="font-bold text-base text-slate-900">
            {title}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">{subtitle}</p>

          <div className="space-y-1.5">
            <label htmlFor="new-pin-input" className="block text-xs font-semibold text-slate-700">
              Nueva clave (4 a 8 dígitos)
            </label>
            <input
              id="new-pin-input"
              type="password"
              inputMode="numeric"
              minLength={4}
              maxLength={8}
              required
              value={pin1}
              onChange={(e) => setPin1(e.target.value)}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="confirm-pin-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Confirmar nueva clave
            </label>
            <input
              id="confirm-pin-input"
              type="password"
              inputMode="numeric"
              minLength={4}
              maxLength={8}
              required
              value={pin2}
              onChange={(e) => setPin2(e.target.value)}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-center font-mono text-lg tracking-[0.35em] font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          {error && <p className="text-xs font-medium text-rose-700">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar clave'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
