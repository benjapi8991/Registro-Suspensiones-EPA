import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Eye,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  GARDENS,
  INSTITUTIONAL_DOMAIN,
  isInstitutionalEmail,
  isSuperAdminEmail,
  MANAGED_ADMIN_EMAILS,
  SUPER_ADMIN_EMAIL,
} from '../data/gardens';
import type {
  AccessRequestDoc,
  AdminPermissionLevel,
  DirectorProfileDoc,
  StoredAdminPermission,
} from '../types';

interface AccessManagerModalProps {
  open: boolean;
  loading: boolean;
  isSuperAdmin: boolean;
  canEdit: boolean;
  adminPermissions: Record<string, StoredAdminPermission>;
  requests: AccessRequestDoc[];
  directors: DirectorProfileDoc[];
  onClose: () => void;
  onRefresh: () => void;
  onAddAdmin: (email: string, permission: AdminPermissionLevel) => Promise<void>;
  onRemoveAdmin: (email: string) => Promise<void>;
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
  onAddAdmin,
  onRemoveAdmin,
  onSetAdminPermission,
  onApproveDirector,
  onRejectRequest,
  onReassignDirector,
  onRevokeDirector,
}: AccessManagerModalProps) {
  const [selectedGardens, setSelectedGardens] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPermission, setNewAdminPermission] = useState<AdminPermissionLevel>('editor');
  const [addError, setAddError] = useState<string | null>(null);
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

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
    setAddError(null);
    setConfirmRemoveEmail(null);
  }, [open, requests, directors]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeAdminEntries = useMemo(() => {
    const map = new Map<string, AdminPermissionLevel>();
    map.set(SUPER_ADMIN_EMAIL.toLowerCase(), 'editor');

    for (const defaultEmail of MANAGED_ADMIN_EMAILS) {
      const lower = defaultEmail.toLowerCase();
      const stored = adminPermissions[lower];
      if (stored === 'revoked') continue;
      map.set(lower, stored === 'viewer' ? 'viewer' : 'editor');
    }

    for (const [email, stored] of Object.entries(adminPermissions)) {
      const lower = email.toLowerCase();
      if (isSuperAdminEmail(lower)) continue;
      if (stored === 'editor' || stored === 'viewer') {
        map.set(lower, stored);
      }
    }

    return Array.from(map.entries()).map(([email, permission]) => ({
      email,
      permission,
      isOwner: isSuperAdminEmail(email),
    }));
  }, [adminPermissions]);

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

  async function handleAddSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = newAdminEmail.trim().toLowerCase();
    setAddError(null);

    if (!cleaned) {
      setAddError('Ingresa un correo institucional.');
      return;
    }
    if (!isInstitutionalEmail(cleaned)) {
      setAddError(`El correo debe pertenecer al dominio @${INSTITUTIONAL_DOMAIN}.`);
      return;
    }
    if (isSuperAdminEmail(cleaned)) {
      setAddError('La Encargada principal ya tiene acceso total.');
      return;
    }
    if (activeAdminEntries.some((entry) => entry.email === cleaned)) {
      setAddError('Este correo ya tiene acceso al panel de Encargadas.');
      return;
    }

    await runAction('add-admin', async () => {
      await onAddAdmin(cleaned, newAdminPermission);
      setNewAdminEmail('');
      setNewAdminPermission('editor');
    });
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
              Accesos institucionales (@{INSTITUTIONAL_DOMAIN})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSuperAdmin
                ? 'Agrega o elimina correos de Encargadas, cambia su rol (Editora/Lectora) y gestiona Directoras.'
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

          {/* Dynamic Authorized Encargadas */}
          <section className="space-y-4">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-bold text-slate-900">
                Encargadas autorizadas ({activeAdminEntries.length})
              </h3>
              <p className="text-xs text-slate-500">
                {isSuperAdmin
                  ? 'Como Encargada principal puedes agregar nuevos correos institucionales, cambiar su permiso entre Editora y Lectora o quitarles el acceso en cualquier momento.'
                  : 'Solo estos correos institucionales pueden ingresar al Panel de Encargadas.'}
              </p>
            </div>

            {isSuperAdmin && (
              <form
                onSubmit={(e) => void handleAddSubmit(e)}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-800">
                  Agregar correo de encargada
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => {
                      setNewAdminEmail(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    placeholder={`nombre.apellido@${INSTITUTIONAL_DOMAIN}`}
                    aria-label="Correo institucional de nueva encargada"
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <select
                    aria-label="Rol de la nueva encargada"
                    value={newAdminPermission}
                    onChange={(e) =>
                      setNewAdminPermission(e.target.value as AdminPermissionLevel)
                    }
                    className="sm:w-36 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="editor">Editora</option>
                    <option value="viewer">Lectora</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyKey === 'add-admin'}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Agregar</span>
                  </button>
                </div>
                {addError && (
                  <p className="text-xs font-medium text-rose-700" role="alert">
                    {addError}
                  </p>
                )}
              </form>
            )}

            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
              {activeAdminEntries.map(({ email, permission: perm, isOwner }) => {
                const busy = busyKey === `perm:${email}` || busyKey === `del:${email}`;
                const confirmingDelete = confirmRemoveEmail === email;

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
                          Control total y gestión de accesos de encargadas
                        </p>
                      )}
                    </div>

                    {isOwner ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-800 shrink-0">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Principal (Editora)</span>
                      </span>
                    ) : isSuperAdmin ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
                        {confirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1">
                            <span className="text-[11px] font-semibold text-rose-800">
                              ¿Quitar acceso?
                            </span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void runAction(`del:${email}`, async () => {
                                  await onRemoveAdmin(email);
                                  setConfirmRemoveEmail(null);
                                })
                              }
                              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                            >
                              Sí, quitar
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmRemoveEmail(null)}
                              className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <>
                            <div
                              className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200"
                              role="group"
                              aria-label={`Permiso para ${email}`}
                            >
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  if (perm !== 'editor') {
                                    void runAction(`perm:${email}`, () =>
                                      onSetAdminPermission(email, 'editor'),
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
                                    void runAction(`perm:${email}`, () =>
                                      onSetAdminPermission(email, 'viewer'),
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
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmRemoveEmail(email)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                              title="Quitar acceso de encargada"
                              aria-label={`Quitar acceso de encargada a ${email}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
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
                con su correo @{INSTITUTIONAL_DOMAIN}, aparecerá aquí.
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
