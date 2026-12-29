import { AlertTriangle, BookOpenCheck, CalendarDays } from 'lucide-react';
import { getTypeShortLabel } from '../data/gardens';
import type { SuspensionType } from '../types';

export function TypeLabel({ type }: { type: SuspensionType }) {
  if (type === 'emergencia') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{getTypeShortLabel(type)}</span>
      </span>
    );
  }
  if (type === 'tecnico') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <BookOpenCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{getTypeShortLabel(type)}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 whitespace-nowrap">
      <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{getTypeShortLabel(type)}</span>
    </span>
  );
}
