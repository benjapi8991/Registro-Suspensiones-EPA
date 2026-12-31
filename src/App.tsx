import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { AccessManagerModal } from './components/AccessManagerModal';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthorizationModal } from './components/AuthorizationModal';
import { ConfirmModal } from './components/ConfirmModal';
import { DirectorPortal } from './components/DirectorPortal';
import { EmailReminderModal } from './components/EmailReminderModal';
import { FilePreviewModal } from './components/FilePreviewModal';
import { LoginView } from './components/LoginView';
import { PendingAccessView } from './components/PendingAccessView';
import { RecordModal, type RecordFormValues } from './components/RecordModal';
import { ToastContainer } from './components/ToastContainer';
import { UploadModal, type PlanningAutoRejectPayload } from './components/UploadModal';
import {
  canonicalizeGardenName,
  DEFAULT_RBDS,
  formatDateCL,
  getGardenNameById,
  INSTITUTIONAL_DOMAIN,
  isDefaultManagedAdminEmail,
  isInstitutionalEmail,
  isSuperAdminEmail,
} from './data/gardens';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  AccessRequestDoc,
  AdminNotificationDoc,
  AdminPermissionLevel,
  AttachmentKind,
  BackupPayload,
  DirectorProfileDoc,
  PlanningAuthorizationStatus,
  StoredAdminPermission,
  StoredFileMeta,
  SuspensionRecord,
  ToastKind,
  ToastMessage,
  UserRole,
} from './types';
import { downloadOficioWord, exportToExcel, exportToPDF } from './utils/exports';
import {
  approveAsDirector,
  batchUpsertGardenRbds,
  createSuspensionRecordInDb,
  createUploadNotification,
  deleteSuspensionRecordInDb,
  fetchAccessManagementData,
  importLegacyRecordsToFirestore,
  mapFirestoreNotification,
  mapFirestoreRecord,
  markAllNotificationsRead,
  markNotificationRead,
  reassignDirectorGarden,
  rejectAccessRequest,
  removeAdminAccess,
  resolveUserIdentity,
  revokeDirectorProfile,
  setAdminPermission,
  submitOrUpdateAccessRequest,
  updatePlanningAuthorization,
  updateRecordAttachmentMeta,
  updateSuspensionRecordInDb,
  upsertGardenRbd,
} from './utils/firestoreService';
import { countBusinessDaysUntil } from './utils/planningReviewer';
import {
  buildFullBackupPayload,
  deleteAttachmentBlob,
  getAttachmentBlob,
  loadPinStore,
  loadRbds,
  loadRecords,
  restoreFromBackupPayload,
  saveAttachmentBlob,
  saveRbds,
  triggerDataUrlDownload,
} from './utils/storage';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [directorProfile, setDirectorProfile] = useState<DirectorProfileDoc | null>(null);
  const [accessRequest, setAccessRequest] = useState<AccessRequestDoc | null>(null);
  const pendingRequestedGardenRef = useRef<string | undefined>(undefined);

  const [records, setRecords] = useState<SuspensionRecord[]>([]);
  const [rbds, setRbds] = useState<Record<string, string>>(() => loadRbds());
  const [legacyRecordsCount, setLegacyRecordsCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Access management state (Admin only)
  const [accessManagerOpen, setAccessManagerOpen] = useState(false);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessRequests, setAccessRequests] = useState<AccessRequestDoc[]>([]);
  const [directors, setDirectors] = useState<DirectorProfileDoc[]>([]);
  const [adminPermissions, setAdminPermissions] = useState<Record<string, StoredAdminPermission>>({});
  const [notifications, setNotifications] = useState<AdminNotificationDoc[]>([]);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initialNotifsLoadedRef = useRef(false);
  const recordsRef = useRef<SuspensionRecord[]>([]);
  recordsRef.current = records;

  // Record / Upload / Delete modals
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SuspensionRecord | null>(null);
  const [preselectedGarden, setPreselectedGarden] = useState('');

  const [uploadModalState, setUploadModalState] = useState<{
    open: boolean;
    record: SuspensionRecord | null;
    kind: AttachmentKind;
  }>({ open: false, record: null, kind: 'evidence' });

  const [previewState, setPreviewState] = useState<{
    open: boolean;
    record: SuspensionRecord | null;
    kind: AttachmentKind;
    fileMeta: StoredFileMeta | null;
    dataUrl: string | null;
    loading: boolean;
  }>({
    open: false,
    record: null,
    kind: 'evidence',
    fileMeta: null,
    dataUrl: null,
    loading: false,
  });

  const [deletingRecord, setDeletingRecord] = useState<SuspensionRecord | null>(null);
  const [deletingAttachment, setDeletingAttachment] = useState<{
    record: SuspensionRecord;
    kind: AttachmentKind;
  } | null>(null);
  const [authModalState, setAuthModalState] = useState<{
    open: boolean;
    record: SuspensionRecord | null;
    initialStatus?: PlanningAuthorizationStatus;
  }>({ open: false, record: null });
  const [emailReminderState, setEmailReminderState] = useState<{
    open: boolean;
    kind: AttachmentKind;
    gardenName: string;
    recordDate: string;
    fileName: string;
  }>({
    open: false,
    kind: 'evidence',
    gardenName: '',
    recordDate: '',
    fileName: '',
  });

  const showToast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshIdentity = useCallback(
    async (firebaseUser: User, requestedGarden?: string) => {
      // Strictly enforce verified @edu.slepaconcagua.gob.cl institutional accounts
      if (!firebaseUser.emailVerified || !isInstitutionalEmail(firebaseUser.email)) {
        await signOut(auth);
        setUser(null);
        setRole(null);
        setDirectorProfile(null);
        setAccessRequest(null);
        showToast(
          `Debes ingresar con un correo institucional verificado @${INSTITUTIONAL_DOMAIN}`,
          'error',
        );
        return;
      }

      const resolved = await resolveUserIdentity(firebaseUser);
      setUser(firebaseUser);
      setDirectorProfile(resolved.directorProfile);

      if (resolved.role === 'pending' && requestedGarden) {
        await submitOrUpdateAccessRequest(firebaseUser, requestedGarden);
        const refreshed = await resolveUserIdentity(firebaseUser);
        setAccessRequest(refreshed.accessRequest);
        setRole('pending');
        showToast('Solicitud de acceso enviada a las Encargadas EPA', 'success');
        return;
      }

      setAccessRequest(resolved.accessRequest);
      setRole(resolved.role);
    },
    [showToast],
  );

  // Auth Readiness Gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        setUser(null);
        setRole(null);
        setDirectorProfile(null);
        setAccessRequest(null);
        setRecords([]);
        setAuthReady(true);
        return;
      }

      const requestedGarden = pendingRequestedGardenRef.current;
      pendingRequestedGardenRef.current = undefined;
      void refreshIdentity(firebaseUser, requestedGarden)
        .catch(() => {
          showToast('No se pudo verificar tu cuenta institucional', 'error');
        })
        .finally(() => {
          setAuthReady(true);
        });
    });

    return unsubscribe;
  }, [refreshIdentity, showToast]);

  // Check if there are legacy records in localStorage available to import
  useEffect(() => {
    const localRecs = loadRecords();
    setLegacyRecordsCount(localRecs.length);
  }, []);

  // Load Firestore gardens metadata (RBDs) when institutional user signs in
  useEffect(() => {
    if (!authReady || !user || (role !== 'admin' && role !== 'director')) return;

    const gardensQuery = query(collection(db, 'gardens'), limit(100));
    const unsubscribe = onSnapshot(
      gardensQuery,
      (snapshot) => {
        const merged: Record<string, string> = { ...DEFAULT_RBDS };
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          const name =
            canonicalizeGardenName(typeof d.name === 'string' ? d.name : '') ||
            getGardenNameById(docSnap.id);
          if (name && typeof d.rbd === 'string') {
            merged[name] = d.rbd;
          }
        }
        setRbds(merged);
        saveRbds(merged);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'gardens');
      },
    );
    return unsubscribe;
  }, [authReady, user, role]);

  // Live suspension records listener — strictly scoped by role
  const uid = user?.uid;
  const directorGardenId = directorProfile?.gardenId;

  useEffect(() => {
    if (!authReady || !uid) return;
    if (role !== 'admin' && role !== 'director') return;
    if (role === 'director' && !directorGardenId) return;

    const pathForListener = 'suspensionRecords';
    const liveQuery =
      role === 'admin'
        ? query(collection(db, pathForListener), limit(500))
        : query(
            collection(db, pathForListener),
            where('gardenId', '==', directorGardenId),
            limit(200),
          );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const loaded = snapshot.docs.map((docSnap) =>
          mapFirestoreRecord(docSnap.id, docSnap.data() as Record<string, unknown>),
        );
        setRecords(loaded);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, pathForListener);
      },
    );

    return unsubscribe;
  }, [authReady, uid, role, directorGardenId]);

  const loadAccessData = useCallback(async () => {
    if (role !== 'admin') return;
    setAccessLoading(true);
    try {
      const data = await fetchAccessManagementData();
      setAccessRequests(data.requests);
      setDirectors(data.directors);
    } finally {
      setAccessLoading(false);
    }
  }, [role]);

  // Fetch pending request badge count when admin enters
  useEffect(() => {
    if (!authReady || role !== 'admin') return;
    void loadAccessData();
  }, [authReady, role, loadAccessData]);

  // Live listener for dynamic Encargada access & permissions (editor / viewer / revoked)
  const currentUserEmailLower = (user?.email || '').trim().toLowerCase();
  useEffect(() => {
    if (!authReady || !uid || role !== 'admin') {
      setAdminPermissions({});
      return;
    }

    const permsQuery = query(collection(db, 'adminPermissions'), limit(100));
    const unsubscribe = onSnapshot(
      permsQuery,
      (snapshot) => {
        const next: Record<string, StoredAdminPermission> = {};
        for (const docSnap of snapshot.docs) {
          const d = docSnap.data();
          if (
            typeof d.email === 'string' &&
            (d.permission === 'editor' ||
              d.permission === 'viewer' ||
              d.permission === 'revoked')
          ) {
            next[d.email.trim().toLowerCase()] = d.permission;
          }
        }
        setAdminPermissions(next);

        if (currentUserEmailLower && !isSuperAdminEmail(currentUserEmailLower)) {
          const stored = next[currentUserEmailLower];
          const stillAllowed =
            stored === 'editor' ||
            stored === 'viewer' ||
            (!stored && isDefaultManagedAdminEmail(currentUserEmailLower));
          if (!stillAllowed) {
            showToast('Tu acceso al Panel de Encargadas fue revocado', 'error');
            void signOut(auth);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'adminPermissions');
      },
    );

    return unsubscribe;
  }, [authReady, uid, role, currentUserEmailLower, showToast]);

  // Live notifications listener for Encargadas when directors upload documents
  useEffect(() => {
    if (!authReady || !uid || role !== 'admin') {
      setNotifications([]);
      seenNotifIdsRef.current = new Set();
      initialNotifsLoadedRef.current = false;
      return;
    }

    const notifQuery = query(
      collection(db, 'notifications'),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const unsubscribe = onSnapshot(
      notifQuery,
      (snapshot) => {
        const list = snapshot.docs.map((docSnap) =>
          mapFirestoreNotification(docSnap.id, docSnap.data() as Record<string, unknown>),
        );

        if (initialNotifsLoadedRef.current) {
          for (const n of list) {
            if (!seenNotifIdsRef.current.has(n.id) && !n.readByUids.includes(uid)) {
              const docLabel = n.kind === 'planning' ? 'una planificación' : 'una evidencia';
              showToast(`${n.gardenName} subió ${docLabel}: ${n.fileName}`, 'info');
            }
          }
        } else {
          initialNotifsLoadedRef.current = true;
        }

        const nextSeen = new Set(seenNotifIdsRef.current);
        for (const n of list) nextSeen.add(n.id);
        seenNotifIdsRef.current = nextSeen;

        setNotifications(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      },
    );

    return unsubscribe;
  }, [authReady, uid, role, showToast]);

  const userEmailLower = (user?.email || '').trim().toLowerCase();
  const isSuperAdmin = role === 'admin' && isSuperAdminEmail(userEmailLower);
  const currentAdminPerm = adminPermissions[userEmailLower];
  const canAdminEdit =
    role === 'admin' &&
    (isSuperAdmin ||
      (currentAdminPerm
        ? currentAdminPerm === 'editor'
        : isDefaultManagedAdminEmail(userEmailLower)));

  // Google institutional Sign-In
  const handleGoogleLogin = useCallback(
    async (requestedGarden?: string) => {
      pendingRequestedGardenRef.current = requestedGarden;
      setSigningIn(true);
      try {
        const result = await signInWithPopup(auth, googleProvider);
        if (!result.user.emailVerified || !isInstitutionalEmail(result.user.email)) {
          await signOut(auth);
          showToast(
            `Solo se permite el ingreso con correo @${INSTITUTIONAL_DOMAIN}`,
            'error',
          );
          return;
        }
        await refreshIdentity(result.user, requestedGarden);
      } catch (err) {
        const code =
          typeof err === 'object' && err && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          showToast('No se pudo iniciar sesión con Google institucional', 'error');
        }
      } finally {
        setSigningIn(false);
      }
    },
    [refreshIdentity, showToast],
  );

  const handleLogout = useCallback(async () => {
    await signOut(auth);
    setRole(null);
    setUser(null);
    setDirectorProfile(null);
    setAccessRequest(null);
    setRecordModalOpen(false);
    setUploadModalState({ open: false, record: null, kind: 'evidence' });
    setAccessManagerOpen(false);
    setDeletingRecord(null);
  }, []);

  // Record CRUD (Admin Editor only)
  const handleSaveRecord = useCallback(
    async (values: RecordFormValues) => {
      if (!user || !canAdminEdit) return;
      try {
        if (values.rbd) {
          await upsertGardenRbd(values.garden, values.rbd);
        }

        if (values.id) {
          await updateSuspensionRecordInDb(values.id, {
            garden: values.garden,
            rbd: values.rbd,
            date: values.date,
            duration: values.duration,
            type: values.type,
            reason: values.reason,
          });
          showToast('Registro actualizado en la nube', 'success');
        } else {
          const now = Date.now();
          await createSuspensionRecordInDb(user.uid, {
            id: `rec-${now}`,
            garden: values.garden,
            rbd: values.rbd,
            date: values.date,
            duration: values.duration,
            type: values.type,
            reason: values.reason,
          });

          if (values.type === 'caue' && values.duration === 'medio' && values.date2) {
            await createSuspensionRecordInDb(user.uid, {
              id: `rec-${now + 1}`,
              garden: values.garden,
              rbd: values.rbd,
              date: values.date2,
              duration: values.duration,
              type: values.type,
              reason: values.reason,
            });
            showToast('2 registros CAUE de medio día guardados en la nube', 'success');
          } else {
            showToast('Suspensión registrada y guardada en la nube', 'success');
          }
        }

        setRecordModalOpen(false);
        setEditingRecord(null);
      } catch {
        showToast('No se pudo guardar el registro en la base de datos', 'error');
      }
    },
    [user, canAdminEdit, showToast],
  );

  const handleSaveGardenRbd = useCallback(
    async (gardenName: string, rbd: string) => {
      if (!user || !canAdminEdit) return;
      try {
        await upsertGardenRbd(gardenName, rbd);
        showToast(
          rbd.trim()
            ? `RBD ${rbd.trim()} guardado para ${gardenName}`
            : `RBD eliminado para ${gardenName}`,
          'success',
        );
      } catch (err) {
        showToast('No se pudo guardar el RBD en la base de datos', 'error');
        throw err;
      }
    },
    [user, canAdminEdit, showToast],
  );

  const handleSaveGardenRbdsBatch = useCallback(
    async (entries: Array<{ gardenName: string; rbd: string }>) => {
      if (!user || !canAdminEdit || entries.length === 0) return;
      try {
        await batchUpsertGardenRbds(entries);
        showToast(
          entries.length === 1
            ? `RBD guardado para ${entries[0].gardenName}`
            : `${entries.length} RBD guardados correctamente`,
          'success',
        );
      } catch (err) {
        showToast('No se pudieron guardar los RBD en la base de datos', 'error');
        throw err;
      }
    },
    [user, canAdminEdit, showToast],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingRecord || !canAdminEdit) return;
    try {
      await deleteSuspensionRecordInDb(deletingRecord.id);
      if (deletingRecord.evidence?.fileId) {
        await deleteAttachmentBlob(deletingRecord.evidence.fileId);
      }
      if (deletingRecord.planning?.fileId) {
        await deleteAttachmentBlob(deletingRecord.planning.fileId);
      }
      setDeletingRecord(null);
      showToast('Registro eliminado', 'info');
    } catch {
      showToast('No se pudo eliminar el registro', 'error');
    }
  }, [deletingRecord, canAdminEdit, showToast]);

  const handleAutoRejectPlanning = useCallback(
    async (recordId: string, payload: PlanningAutoRejectPayload) => {
      if (!user || role !== 'director') return;
      const target = recordsRef.current.find((item) => item.id === recordId);
      if (target?.planningAuthorization?.status === 'autorizada') return;

      const notePrefix = `Rechazada automáticamente por plazo vencido (Modalidad ${payload.modality}: mínimo ${payload.requiredDays} días hábiles de anticipación). `;
      const note = `${notePrefix}${payload.detail}`.slice(0, 500);

      try {
        await updatePlanningAuthorization(recordId, {
          status: 'no_autorizada',
          note,
          byEmail: (user.email || '').trim().toLowerCase(),
          at: new Date().toISOString(),
        });
        showToast(
          'Planificación rechazada automáticamente y marcada como No autorizada por estar fuera de plazo',
          'error',
        );
      } catch {
        showToast('No se pudo registrar el rechazo automático por plazo vencido', 'error');
      }
    },
    [user, role, showToast],
  );

  // Attachments: metadata in Firestore + file bytes in IndexedDB
  const handleUploadFile = useCallback(
    async (
      recordId: string,
      kind: AttachmentKind,
      file: File,
      planningApproval?: {
        webApproved: boolean;
        reviewModality: 'A' | 'B';
        reviewedAt: string;
      },
    ) => {
      if (role === 'admin' && !canAdminEdit) {
        showToast('Tu cuenta está configurada en modo solo lectura', 'warning');
        return;
      }

      if (role === 'director' && kind === 'planning' && user) {
        const rec = recordsRef.current.find((item) => item.id === recordId);
        if (rec) {
          const modality = planningApproval?.reviewModality ?? 'B';
          const requiredDays = modality === 'A' ? 10 : 5;
          const daysLeft = countBusinessDaysUntil(rec.date);
          if (daysLeft === null || daysLeft < requiredDays) {
            const detail =
              daysLeft === null
                ? 'No se pudo verificar la fecha de la suspensión.'
                : daysLeft >= 0
                  ? `Faltan solo ${daysLeft} ${daysLeft === 1 ? 'día hábil' : 'días hábiles'} hasta la fecha registrada.`
                  : `La fecha registrada ya pasó (${Math.abs(daysLeft)} ${Math.abs(daysLeft) === 1 ? 'día hábil' : 'días hábiles'} atrás).`;
            await handleAutoRejectPlanning(recordId, {
              modality,
              requiredDays,
              businessDaysLeft: daysLeft,
              detail,
            });
            return;
          }
        }
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const fileId = `${recordId}-${kind}`;
        await saveAttachmentBlob({
          id: fileId,
          name: file.name,
          type: file.type || 'application/octet-stream',
          data: dataUrl,
          updatedAt: new Date().toISOString(),
        });

        const meta: StoredFileMeta = {
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          fileId,
          uploadedAt: new Date().toISOString(),
          ...(kind === 'planning' && planningApproval
            ? {
                webApproved: planningApproval.webApproved,
                reviewModality: planningApproval.reviewModality,
                reviewedAt: planningApproval.reviewedAt,
              }
            : {}),
        };

        await updateRecordAttachmentMeta(recordId, kind, meta);

        // Notify Encargadas in real time when a Director uploads a document
        if (role === 'director' && user) {
          const rec = recordsRef.current.find((item) => item.id === recordId);
          if (rec) {
            try {
              await createUploadNotification({
                recordId,
                gardenName: rec.garden,
                recordDate: rec.date,
                kind,
                fileName: file.name,
                uploadedByUid: user.uid,
                uploadedByEmail: user.email || '',
              });
            } catch {
              // Keep upload successful even if notification write fails transiently
            }
            setEmailReminderState({
              open: true,
              kind,
              gardenName: rec.garden,
              recordDate: rec.date,
              fileName: file.name,
            });
          }
        }

        setUploadModalState({ open: false, record: null, kind: 'evidence' });
        showToast(
          kind === 'planning'
            ? 'Planificación visada por la página web y guardada correctamente'
            : 'Archivo registrado correctamente',
          'success',
        );
      } catch {
        showToast('No se pudo guardar el archivo seleccionado', 'error');
      }
    },
    [role, user, canAdminEdit, handleAutoRejectPlanning, showToast],
  );

  const handleMarkNotificationRead = useCallback(
    async (notifId: string) => {
      if (!user) return;
      const target = notifications.find((n) => n.id === notifId);
      if (!target || target.readByUids.includes(user.uid)) return;
      try {
        await markNotificationRead(notifId, user.uid);
      } catch {
        // Non-blocking
      }
    },
    [user, notifications],
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    if (!user) return;
    const unreadIds = notifications
      .filter((n) => !n.readByUids.includes(user.uid))
      .map((n) => n.id);
    if (unreadIds.length === 0) return;
    try {
      await markAllNotificationsRead(unreadIds, user.uid);
    } catch {
      showToast('No se pudieron marcar las notificaciones como leídas', 'error');
    }
  }, [user, notifications, showToast]);

  const handleSavePlanningAuthorization = useCallback(
    async (
      recordId: string,
      status: PlanningAuthorizationStatus,
      note: string,
    ) => {
      if (!user || !canAdminEdit) {
        showToast('Tu cuenta está configurada en modo solo lectura', 'warning');
        return;
      }
      try {
        await updatePlanningAuthorization(recordId, {
          status,
          byEmail: (user.email || '').trim().toLowerCase(),
          at: new Date().toISOString(),
          ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}),
        });
        setAuthModalState({ open: false, record: null });
        showToast(
          status === 'autorizada'
            ? 'Planificación marcada como Autorizada'
            : 'Planificación marcada como No autorizada',
          status === 'autorizada' ? 'success' : 'info',
        );
      } catch {
        showToast('No se pudo guardar la autorización', 'error');
      }
    },
    [user, canAdminEdit, showToast],
  );

  const handleConfirmDeleteAttachment = useCallback(async () => {
    if (!deletingAttachment) return;
    if (role === 'admin' && !canAdminEdit) {
      showToast('Tu cuenta está configurada en modo solo lectura', 'warning');
      setDeletingAttachment(null);
      return;
    }

    const { record, kind } = deletingAttachment;
    const meta = kind === 'planning' ? record.planning : record.evidence;

    try {
      await updateRecordAttachmentMeta(record.id, kind, null);
      if (meta?.fileId) {
        try {
          await deleteAttachmentBlob(meta.fileId);
        } catch {
          // Ignore if local blob does not exist in this browser
        }
      }
      setPreviewState((prev) =>
        prev.open && prev.record?.id === record.id && prev.kind === kind
          ? {
              open: false,
              record: null,
              kind: 'evidence',
              fileMeta: null,
              dataUrl: null,
              loading: false,
            }
          : prev,
      );
      setDeletingAttachment(null);
      showToast(
        kind === 'planning'
          ? 'Planificación eliminada. Ya puedes subir una nueva.'
          : 'Evidencia eliminada. Ya puedes subir una nueva.',
        'info',
      );
    } catch {
      showToast('No se pudo eliminar el documento', 'error');
    }
  }, [deletingAttachment, role, canAdminEdit, showToast]);

  const handleDownloadFile = useCallback(
    async (record: SuspensionRecord, kind: AttachmentKind) => {
      const meta = kind === 'planning' ? record.planning : record.evidence;
      if (!meta) {
        showToast('No hay archivo disponible para descargar', 'warning');
        return;
      }

      if (meta.data) {
        triggerDataUrlDownload(meta.data, meta.name);
        showToast(`Descargando ${meta.name}`, 'success');
        return;
      }

      if (!meta.fileId) {
        showToast('No hay archivo descargable asociado.', 'warning');
        return;
      }

      try {
        const blob = await getAttachmentBlob(meta.fileId);
        if (!blob) {
          showToast(
            'El archivo adjunto fue subido desde otro equipo; puedes incluirlo con Respaldar/Restaurar.',
            'warning',
          );
          return;
        }
        triggerDataUrlDownload(blob.data, blob.name || meta.name);
        showToast(`Descargando ${meta.name}`, 'success');
      } catch {
        showToast('Error al recuperar el archivo adjunto', 'error');
      }
    },
    [showToast],
  );

  const handlePreviewFile = useCallback(
    async (record: SuspensionRecord, kind: AttachmentKind) => {
      const meta = kind === 'planning' ? record.planning : record.evidence;
      if (!meta) {
        showToast('No hay archivo disponible para previsualizar', 'warning');
        return;
      }

      if (meta.data) {
        setPreviewState({
          open: true,
          record,
          kind,
          fileMeta: meta,
          dataUrl: meta.data,
          loading: false,
        });
        return;
      }

      setPreviewState({
        open: true,
        record,
        kind,
        fileMeta: meta,
        dataUrl: null,
        loading: true,
      });

      if (!meta.fileId) {
        setPreviewState((prev) => ({ ...prev, loading: false }));
        return;
      }

      try {
        const blob = await getAttachmentBlob(meta.fileId);
        setPreviewState((prev) =>
          prev.open && prev.fileMeta?.fileId === meta.fileId
            ? { ...prev, dataUrl: blob?.data || null, loading: false }
            : prev,
        );
      } catch {
        setPreviewState((prev) => ({ ...prev, dataUrl: null, loading: false }));
        showToast('No se pudo cargar la vista previa del archivo', 'error');
      }
    },
    [showToast],
  );

  // Import legacy records saved before Firebase setup
  const handleImportLegacy = useCallback(async () => {
    if (!user || !canAdminEdit) return;
    const localRecs = loadRecords();
    if (localRecs.length === 0) return;
    try {
      const count = await importLegacyRecordsToFirestore(user.uid, localRecs);
      showToast(`Se importaron ${count} registros locales a la nube`, 'success');
      setLegacyRecordsCount(0);
    } catch {
      showToast('Error al importar los registros locales', 'error');
    }
  }, [user, canAdminEdit, showToast]);

  // Backup / Restore / Exports
  const handleBackup = useCallback(async () => {
    try {
      const payload = await buildFullBackupPayload(records, rbds, loadPinStore());
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const today = new Date().toISOString().split('T')[0];
      a.href = url;
      a.download = `Respaldo_Suspensiones_EPA_SLEP_${today}.json`;
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 200);
      showToast('Copia de seguridad descargada correctamente', 'success');
    } catch {
      showToast('No se pudo generar el respaldo', 'error');
    }
  }, [records, rbds, showToast]);

  const handleRestore = useCallback(
    async (file: File) => {
      if (!user || !canAdminEdit) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text) as BackupPayload;
        const restored = await restoreFromBackupPayload(data);
        if (role === 'admin') {
          await importLegacyRecordsToFirestore(user.uid, restored.records);
        }
        setRbds(restored.rbds);
        showToast('Respaldo restaurado y sincronizado en la nube', 'success');
      } catch {
        showToast('El archivo de respaldo no es válido o no se pudo leer', 'error');
      }
    },
    [user, role, canAdminEdit, showToast],
  );

  const handleExportExcel = useCallback(() => {
    const res = exportToExcel(records, rbds);
    if (res.ok) {
      showToast('Reporte Excel (.xlsx) descargado correctamente', 'success');
    } else {
      showToast(res.error || 'No se pudo exportar Excel', 'warning');
    }
  }, [records, rbds, showToast]);

  const handleExportPDF = useCallback(() => {
    const res = exportToPDF(records, rbds);
    if (res.ok) {
      showToast('Reporte PDF descargado correctamente', 'success');
    } else {
      showToast(res.error || 'No se pudo exportar PDF', 'warning');
    }
  }, [records, rbds, showToast]);

  const handleDownloadOficio = useCallback(
    async (record: SuspensionRecord) => {
      const res = await downloadOficioWord(record, rbds);
      if (res.ok) {
        showToast('Oficio Word (.docx) descargado correctamente', 'success');
      } else {
        showToast(res.error || 'No se pudo generar el oficio', 'warning');
      }
    },
    [rbds, showToast],
  );

  const pendingRequestsCount = accessRequests.filter((r) => r.status === 'pending').length;

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-600 text-sm font-medium">
        Verificando sesión institucional...
      </div>
    );
  }

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {role === null && (
        <LoginView
          onGoogleLogin={handleGoogleLogin}
          signingIn={signingIn}
        />
      )}

      {role === 'pending' && user && (
        <PendingAccessView
          userEmail={user.email || ''}
          userName={user.displayName || ''}
          accessRequest={accessRequest}
          onSubmitRequest={async (gardenName) => {
            await submitOrUpdateAccessRequest(user, gardenName);
            await refreshIdentity(user);
            showToast('Solicitud enviada a las Encargadas EPA', 'success');
          }}
          onRefresh={async () => {
            await refreshIdentity(user);
          }}
          onLogout={() => void handleLogout()}
        />
      )}

      {role === 'admin' && user && (
        <AdminDashboard
          currentUserUid={user.uid}
          userEmail={user.email || ''}
          canEdit={canAdminEdit}
          isSuperAdmin={isSuperAdmin}
          records={records}
          notifications={notifications}
          rbds={rbds}
          pendingRequestsCount={pendingRequestsCount}
          legacyRecordsCount={legacyRecordsCount}
          onExportExcel={handleExportExcel}
          onExportPDF={handleExportPDF}
          onBackup={() => void handleBackup()}
          onRestore={(file) => void handleRestore(file)}
          onImportLegacy={() => void handleImportLegacy()}
          onOpenNewRecord={(garden) => {
            setEditingRecord(null);
            setPreselectedGarden(garden);
            setRecordModalOpen(true);
          }}
          onEditRecord={(rec) => {
            setEditingRecord(rec);
            setPreselectedGarden(rec.garden);
            setRecordModalOpen(true);
          }}
          onDeleteRecord={(rec) => setDeletingRecord(rec)}
          onOpenUpload={(rec, kind) =>
            setUploadModalState({ open: true, record: rec, kind })
          }
          onPreviewFile={(rec, kind) => void handlePreviewFile(rec, kind)}
          onDownloadFile={(rec, kind) => void handleDownloadFile(rec, kind)}
          onDownloadOficio={handleDownloadOficio}
          onOpenAuthorization={(rec, initialStatus) =>
            setAuthModalState({ open: true, record: rec, initialStatus })
          }
          onMarkNotificationRead={(notifId) => void handleMarkNotificationRead(notifId)}
          onMarkAllNotificationsRead={() => void handleMarkAllNotificationsRead()}
          onSaveRbd={handleSaveGardenRbd}
          onSaveRbdsBatch={handleSaveGardenRbdsBatch}
          onOpenAccessManager={() => {
            setAccessManagerOpen(true);
            void loadAccessData();
          }}
          onLogout={() => void handleLogout()}
        />
      )}

      {role === 'director' && user && directorProfile && (
        <DirectorPortal
          userEmail={user.email || ''}
          garden={directorProfile.gardenName}
          rbd={rbds[directorProfile.gardenName]}
          records={records}
          onOpenUpload={(rec, kind) =>
            setUploadModalState({ open: true, record: rec, kind })
          }
          onDownloadFile={(rec, kind) => void handleDownloadFile(rec, kind)}
          onDeleteFile={(rec, kind) => setDeletingAttachment({ record: rec, kind })}
          onLogout={() => void handleLogout()}
        />
      )}

      <RecordModal
        open={recordModalOpen}
        editingRecord={editingRecord}
        preselectedGarden={preselectedGarden}
        records={records}
        rbds={rbds}
        onClose={() => {
          setRecordModalOpen(false);
          setEditingRecord(null);
        }}
        onSave={(values) => void handleSaveRecord(values)}
      />

      <UploadModal
        open={uploadModalState.open}
        record={uploadModalState.record}
        kind={uploadModalState.kind}
        isDirector={role === 'director'}
        onAutoRejectPlanning={handleAutoRejectPlanning}
        onClose={() =>
          setUploadModalState({ open: false, record: null, kind: 'evidence' })
        }
        onUpload={handleUploadFile}
      />

      <AccessManagerModal
        open={accessManagerOpen}
        loading={accessLoading}
        isSuperAdmin={isSuperAdmin}
        canEdit={canAdminEdit}
        adminPermissions={adminPermissions}
        requests={accessRequests}
        directors={directors}
        onClose={() => setAccessManagerOpen(false)}
        onRefresh={() => void loadAccessData()}
        onAddAdmin={async (email, permission) => {
          if (!user || !isSuperAdmin) return;
          try {
            await setAdminPermission(user.uid, email, permission);
            showToast(
              `${email} agregada como ${permission === 'editor' ? 'Editora' : 'Lectora'}`,
              'success',
            );
          } catch {
            showToast('No se pudo agregar el correo de encargada', 'error');
          }
        }}
        onRemoveAdmin={async (email) => {
          if (!user || !isSuperAdmin) return;
          try {
            await removeAdminAccess(user.uid, email);
            showToast(`Acceso de encargada quitado para ${email}`, 'info');
          } catch {
            showToast('No se pudo quitar el acceso de encargada', 'error');
          }
        }}
        onSetAdminPermission={async (targetEmail, permission) => {
          if (!user || !isSuperAdmin) return;
          try {
            await setAdminPermission(user.uid, targetEmail, permission);
            showToast(
              `${targetEmail} configurada como ${permission === 'editor' ? 'Editora' : 'Lectora'}`,
              'success',
            );
          } catch {
            showToast('No se pudo actualizar el permiso de la encargada', 'error');
          }
        }}
        onApproveDirector={async (req, gardenName) => {
          if (!user || !canAdminEdit) return;
          await approveAsDirector(user.uid, req, gardenName);
          showToast(`${req.email} asignada como Directora de ${gardenName}`, 'success');
          await loadAccessData();
        }}
        onRejectRequest={async (requestUid) => {
          if (!canAdminEdit) return;
          await rejectAccessRequest(requestUid);
          showToast('Solicitud rechazada', 'info');
          await loadAccessData();
        }}
        onReassignDirector={async (dir, gardenName) => {
          if (!user || !canAdminEdit) return;
          await reassignDirectorGarden(user.uid, dir, gardenName);
          showToast(`Jardín actualizado para ${dir.email}`, 'success');
          await loadAccessData();
        }}
        onRevokeDirector={async (targetUid) => {
          if (!canAdminEdit) return;
          await revokeDirectorProfile(targetUid);
          showToast('Acceso de directora revocado', 'info');
          await loadAccessData();
        }}
      />

      <FilePreviewModal
        open={previewState.open}
        gardenName={previewState.record?.garden || ''}
        kind={previewState.kind}
        fileMeta={previewState.fileMeta}
        planningAuthorization={previewState.record?.planningAuthorization}
        dataUrl={previewState.dataUrl}
        loading={previewState.loading}
        onClose={() =>
          setPreviewState({
            open: false,
            record: null,
            kind: 'evidence',
            fileMeta: null,
            dataUrl: null,
            loading: false,
          })
        }
        onDownload={() => {
          if (previewState.record) {
            void handleDownloadFile(previewState.record, previewState.kind);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(deletingRecord)}
        title="Eliminar registro"
        description={
          deletingRecord
            ? `¿Deseas eliminar la suspensión de ${deletingRecord.garden} del ${formatDateCL(deletingRecord.date)}?`
            : ''
        }
        confirmLabel="Eliminar"
        onCancel={() => setDeletingRecord(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <ConfirmModal
        open={Boolean(deletingAttachment)}
        title={
          deletingAttachment?.kind === 'planning'
            ? 'Eliminar planificación'
            : 'Eliminar evidencia'
        }
        description={
          deletingAttachment
            ? (() => {
                const fileName =
                  deletingAttachment.kind === 'planning'
                    ? deletingAttachment.record.planning?.name
                    : deletingAttachment.record.evidence?.name;
                const docLabel =
                  deletingAttachment.kind === 'planning'
                    ? 'la planificación'
                    : 'la evidencia';
                return `¿Deseas eliminar ${docLabel}${fileName ? ` "${fileName}"` : ''}? Después podrás volver a subir un nuevo archivo.`;
              })()
            : ''
        }
        confirmLabel="Eliminar documento"
        onCancel={() => setDeletingAttachment(null)}
        onConfirm={() => void handleConfirmDeleteAttachment()}
      />

      <AuthorizationModal
        open={authModalState.open}
        record={authModalState.record}
        initialStatus={authModalState.initialStatus}
        onClose={() => setAuthModalState({ open: false, record: null })}
        onSave={handleSavePlanningAuthorization}
      />

      <EmailReminderModal
        open={emailReminderState.open}
        kind={emailReminderState.kind}
        gardenName={emailReminderState.gardenName}
        recordDate={emailReminderState.recordDate}
        fileName={emailReminderState.fileName}
        onClose={() => setEmailReminderState((prev) => ({ ...prev, open: false }))}
      />
    </>
  );
}
