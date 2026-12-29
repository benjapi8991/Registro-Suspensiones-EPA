import { useEffect, useState } from 'react';
import { Check, Eye, Pencil, ShieldCheck, Trash2, UserCheck, X } from 'lucide-react';
import {
  AUTHORIZED_ADMIN_EMAILS,
  GARDENS,
  isSuperAdminEmail,
} from '../data/gardens';
import type {
  AccessRequestDoc,
  AdminPermissionLevel,
  DirectorProfileDoc,
} from '../types';

interface AccessManagerModalProps {
  open: boolean;
  loading: boolean;
  isSuperAdmin: boolean;
  canEdit: boolean;
  adminPermissions: Record<string, AdminPermissionLevel>;
  requests: AccessRequestDoc[];
  directors: DirectorProfileDoc[];
  onClose: () => void;
  onRefresh: () => void;
  onSetAdminPermission: (
    targetEmail: string,
    permission: AdminPermissionLevel,
  ) => Promise<void>;
  onApproveDirector: (request: AccessRequestDoc, gardenName: string) => Promise<void>;
  onRejectRequest: (requestUid: string) => Promise<void>;
  onReassignDirector: (director: DirectorProfileDoc, gardenName: string) => Promise<void>;
  onRevokeDirector: (uid: string) => Promise<void>;
}

export function AccessManagerModal({
  open,
  loading,
  isSuperAdmin,
  canEdit,
  adminPermissions,
  requests,
  directors,
  onClose,
  onRefresh,
  onSetAdminPermission,
  onApproveDirector,
  onRejectRequest,
  onReassignDirector,
  onRevokeDirector,
}: AccessManagerModalProps) {
  const [selectedGardens, setSelectedGardens] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const defaults: Record<string, string> = {};
    for (const req of requests) {
      defaults[req.uid] = req.requestedGardenName || GARDENS[0];
    }
    for (const dir of directors) {
      defaults[dir.uid] = dir.gardenName;
    }
    setSelectedGardens(defaults);
  }, [open, requests, directors]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  async function runAction(key: string, fn: () => Promise<void>) {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="access-manager-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-3xl w-full overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="access-manager-title" className="font-bold text-base text-slate-900">
              Accesos institucionales (@edu.slepaconcagua.gob.cl)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSuperAdmin
                ? 'Gestiona Directoras y define si Fernanda y Carola tienen rol Editora o Lectora.'
                : canEdit
                  ? 'Aprueba Directoras de jardín y visualiza las Encargadas autorizadas.'
                  : 'Vista de solo lectura de accesos institucionales.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Actualizar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              aria-label="Cerrar ventana"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-8 overflow-y-auto flex-1">
          {loading && (
            <p className="text-sm text-slate-500 text-center py-4">
              Cargando accesos institucionales...
            </p>
          )}

          {/* Authorized Encargadas (Fixed 3 accounts with permission switcher for Maira) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Encargadas autorizadas ({AUTHORIZED_ADMIN_EMAILS.length})
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              {isSuperAdmin
                ? 'Como Encargada principal puedes cambiar el acceso de Fernanda y Carola entre Editora y Lectora en cualquier momento.'
                : 'Solo estos correos institucionales pueden ingresar al Panel de Encargadas.'}
            </p>
            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {AUTHORIZED_ADMIN_EMAILS.map((email) => {
                const emailLower = email.toLowerCase();
                const isOwner = isSuperAdminEmail(emailLower);
                const perm: AdminPermissionLevel = isOwner
                  ? 'editor'
                  : adminPermissions[emailLower] || 'editor';
                const busy = busyKey === `perm:${emailLower}`;

                return (
                  <div
                    key={email}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-mono font-medium text-slate-800 truncate">
                        {email}
                      </p>
                      {isOwner && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Control total y gestión de permisos de encargadas
                        </p>
                      )}
                    </div>

                    {isOwner ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800 shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Principal (Editora)</span>
                      </span>
                    ) : isSuperAdmin ? (
                      <div
                        className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0 self-start sm:self-auto"
                        role="group"
                        aria-label={`Permiso para ${email}`}
                      >
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (perm !== 'editor') {
                              void runAction(`perm:${emailLower}`, () =>
                                onSetAdminPermission(emailLower, 'editor'),
                              );
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                            perm === 'editor'
                              ? 'bg-white text-blue-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Pencil className="w-3 h-3" aria-hidden="true" />
                          <span>Editora</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (perm !== 'viewer') {
                              void runAction(`perm:${emailLower}`, () =>
                                onSetAdminPermission(emailLower, 'viewer'),
                              );
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                            perm === 'viewer'
                              ? 'bg-white text-amber-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Eye className="w-3 h-3" aria-hidden="true" />
                          <span>Lectora</span>
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                          perm === 'viewer' ? 'text-amber-700' : 'text-blue-700'
                        }`}
                      >
                        {perm === 'viewer' ? (
                          <>
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Lectora</span>
                          </>
                        ) : (
                          <>
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Editora</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pending Requests */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Solicitudes de Directoras pendientes ({pendingRequests.length})
            </h3>
            {pendingRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 border-t border-slate-100">
                No hay solicitudes pendientes. Cuando una directora ingrese por primera vez
                con su correo @edu.slepaconcagua.gob.cl, aparecerá aquí.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {pendingRequests.map((req) => (
                  <div
                    key={req.uid}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {req.displayName || req.email}
                      </p>
                      <p className="text-xs text-slate-500 font-mono truncate">{req.email}</p>
                    </div>

                    {canEdit ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Jardín para ${req.email}`}
                          value={selectedGardens[req.uid] || req.requestedGardenName || GARDENS[0]}
                          onChange={(e) =>
                            setSelectedGardens((prev) => ({
                              ...prev,
                              [req.uid]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 max-w-[220px]"
                        >
                          {GARDENS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={busyKey === req.uid}
                          onClick={() =>
                            void runAction(req.uid, () =>
                              onApproveDirector(
                                req,
                                selectedGardens[req.uid] || req.requestedGardenName || GARDENS[0],
                              ),
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Aprobar Directora</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyKey === req.uid}
                          onClick={() =>
                            void runAction(req.uid, () => onRejectRequest(req.uid))
                          }
                          className="px-2.5 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Rechazar
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500 font-medium">
                        {req.requestedGardenName}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Active Directors */}
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Directoras asignadas ({directors.length})
            </h3>
            {directors.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 border-t border-slate-100">
                Aún no hay directoras vinculadas con cuenta institucional.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                {directors.map((dir) => (
                  <div
                    key={dir.uid}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {dir.displayName || dir.email}
                      </p>
                      <p className="text-xs text-slate-500 font-mono truncate">{dir.email}</p>
                    </div>
                    {canEdit ? (
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Reasignar jardín para ${dir.email}`}
                          value={selectedGardens[dir.uid] || dir.gardenName}
                          onChange={(e) =>
                            setSelectedGardens((prev) => ({
                              ...prev,
                              [dir.uid]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 max-w-[210px]"
                        >
                          {GARDENS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                        {(selectedGardens[dir.uid] || dir.gardenName) !== dir.gardenName && (
                          <button
                            type="button"
                            disabled={busyKey === dir.uid}
                            onClick={() =>
                              void runAction(dir.uid, () =>
                                onReassignDirector(
                                  dir,
                                  selectedGardens[dir.uid] || dir.gardenName,
                                ),
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Guardar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === dir.uid}
                          onClick={() =>
                            void runAction(dir.uid, () => onRevokeDirector(dir.uid))
                          }
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Quitar acceso"
                          aria-label={`Quitar acceso de ${dir.email}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-slate-600 shrink-0">
                        {dir.gardenName}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
