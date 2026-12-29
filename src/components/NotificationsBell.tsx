import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ClipboardList, FileText } from 'lucide-react';
import { formatDateCL } from '../data/gardens';
import type { AdminNotificationDoc } from '../types';

interface NotificationsBellProps {
  currentUserUid: string;
  notifications: AdminNotificationDoc[];
  onSelectNotification: (notif: AdminNotificationDoc) => void;
  onMarkAllRead: () => void;
}

function formatRelativeTime(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (diffSec < 60) return 'Hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return new Date(then).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function NotificationsBell({
  currentUserUid,
  notifications,
  onSelectNotification,
  onMarkAllRead,
}: NotificationsBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const unreadCount = notifications.filter(
    (n) => !n.readByUids.includes(currentUserUid),
  ).length;

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
        aria-label={
          unreadCount > 0
            ? `Notificaciones (${unreadCount} sin leer)`
            : 'Notificaciones'
        }
        aria-expanded={open}
        title="Notificaciones de documentos subidos"
      >
        <Bell className="w-4.5 h-4.5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-[340px] sm:w-[390px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden z-50"
          role="dialog"
          aria-label="Notificaciones de encargadas"
        >
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-bold text-slate-900">Notificaciones</h3>
              {unreadCount > 0 && (
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 tabular-nums">
                  {unreadCount} {unreadCount === 1 ? 'nueva' : 'nuevas'}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Marcar leídas</span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-slate-500">
              Aún no hay avisos de documentos subidos por las directoras.
            </div>
          ) : (
            <ul className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
              {notifications.map((n) => {
                const isUnread = !n.readByUids.includes(currentUserUid);
                const isPlanning = n.kind === 'planning';
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectNotification(n);
                        setOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        isUnread
                          ? 'bg-sky-50/60 hover:bg-sky-50'
                          : 'bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isPlanning
                            ? 'bg-indigo-100 text-indigo-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {isPlanning ? (
                          <ClipboardList className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <FileText className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 leading-snug">
                            {n.gardenName}
                          </p>
                          {isUnread && (
                            <span
                              className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1"
                              aria-label="Sin leer"
                            />
                          )}
                        </div>
                        <p className="text-xs text-slate-700 leading-snug">
                          Subió{' '}
                          <strong>
                            {isPlanning ? 'una planificación' : 'una evidencia'}
                          </strong>
                          {n.recordDate ? ` (${formatDateCL(n.recordDate)})` : ''}:{' '}
                          <span className="font-medium text-slate-800 break-words">
                            {n.fileName}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 flex items-center justify-between gap-2 pt-0.5">
                          <span className="truncate font-mono">{n.uploadedByEmail}</span>
                          <span className="shrink-0 whitespace-nowrap">
                            {formatRelativeTime(n.createdAt)}
                          </span>
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
