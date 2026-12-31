import type { User } from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  canonicalizeGardenName,
  getAdminPermissionDocId,
  isDefaultManagedAdminEmail,
  isSuperAdminEmail,
  slugifyGardenId,
} from '../data/gardens';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AccessRequestDoc,
  AdminNotificationDoc,
  AdminUserDoc,
  AttachmentKind,
  DirectorProfileDoc,
  PlanningAuthorization,
  StoredAdminPermission,
  StoredFileMeta,
  SuspensionDuration,
  SuspensionRecord,
  SuspensionType,
} from '../types';

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function sanitizeAttachmentMeta(meta: StoredFileMeta | null): Record<string, unknown> | null {
  if (!meta) return null;
  const cleaned: Record<string, unknown> = {
    name: String(meta.name || 'archivo').slice(0, 240),
    type: String(meta.type || 'application/octet-stream').slice(0, 120),
    fileId: String(meta.fileId || `file-${Date.now()}`).slice(0, 160),
    uploadedAt: String(meta.uploadedAt || new Date().toISOString()).slice(0, 40),
  };
  if (typeof meta.size === 'number' && Number.isFinite(meta.size) && meta.size >= 0) {
    cleaned.size = Math.min(100_000_000, Math.round(meta.size));
  }
  if (typeof meta.notebookApproved === 'boolean') {
    cleaned.notebookApproved = meta.notebookApproved;
  }
  if (typeof meta.webApproved === 'boolean') {
    cleaned.webApproved = meta.webApproved;
  }
  if (meta.reviewModality === 'A' || meta.reviewModality === 'B') {
    cleaned.reviewModality = meta.reviewModality;
  }
  if (typeof meta.reviewedAt === 'string' && meta.reviewedAt.trim().length > 0) {
    cleaned.reviewedAt = meta.reviewedAt.trim().slice(0, 40);
  }
  return cleaned;
}

function parsePlanningAuthorization(raw: unknown): PlanningAuthorization | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.status !== 'autorizada' && obj.status !== 'no_autorizada') return null;
  const byEmail = typeof obj.byEmail === 'string' ? obj.byEmail : '';
  const at = typeof obj.at === 'string' ? obj.at : '';
  if (!byEmail || !at) return null;
  const note = typeof obj.note === 'string' && obj.note.trim().length > 0 ? obj.note.trim() : undefined;
  return {
    status: obj.status,
    ...(note ? { note } : {}),
    byEmail,
    at,
  };
}

export function mapFirestoreRecord(id: string, data: Record<string, unknown>): SuspensionRecord {
  const evidenceRaw = data.evidence as StoredFileMeta | null | undefined;
  const planningRaw = data.planning as StoredFileMeta | null | undefined;

  return {
    id,
    gardenId: String(data.gardenId || ''),
    garden: canonicalizeGardenName(String(data.garden || '')),
    rbd: String(data.rbd || ''),
    date: String(data.date || ''),
    duration: (data.duration === 'medio' ? 'medio' : 'completo') as SuspensionDuration,
    type: (
      data.type === 'tecnico' || data.type === 'caue' ? data.type : 'emergencia'
    ) as SuspensionType,
    reason: String(data.reason || ''),
    evidence: evidenceRaw ? { ...evidenceRaw } : null,
    planning: planningRaw ? { ...planningRaw } : null,
    planningAuthorization: parsePlanningAuthorization(data.planningAuthorization),
    createdByUid: typeof data.createdByUid === 'string' ? data.createdByUid : undefined,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export interface ResolvedIdentity {
  role: 'admin' | 'director' | 'pending';
  directorProfile: DirectorProfileDoc | null;
  accessRequest: AccessRequestDoc | null;
}

export async function resolveUserIdentity(user: User): Promise<ResolvedIdentity> {
  const emailLower = (user.email || '').trim().toLowerCase();

  // 1. Root Super Encargada (always authorized)
  if (isSuperAdminEmail(emailLower)) {
    return { role: 'admin', directorProfile: null, accessRequest: null };
  }

  // 2. Dynamic Encargada authorization via /adminPermissions/{permId}
  const permDocId = getAdminPermissionDocId(emailLower);
  if (permDocId) {
    try {
      const permSnap = await getDoc(doc(db, 'adminPermissions', permDocId));
      if (permSnap.exists()) {
        const d = permSnap.data() as Record<string, unknown>;
        const storedEmail = String(d.email || '').trim().toLowerCase();
        const perm = String(d.permission || '');
        if (storedEmail === emailLower && (perm === 'editor' || perm === 'viewer')) {
          return { role: 'admin', directorProfile: null, accessRequest: null };
        }
        // Explicitly revoked or mismatched -> not an admin
      } else if (isDefaultManagedAdminEmail(emailLower)) {
        // Legacy defaults (Fernanda / Carola) keep access until explicitly revoked
        return { role: 'admin', directorProfile: null, accessRequest: null };
      }
    } catch {
      // Fail closed if permission doc cannot be verified; continue checking director/pending
    }
  }

  // 3. Check /directorProfiles/{uid}
  const dirPath = `directorProfiles/${user.uid}`;
  try {
    const dirSnap = await getDoc(doc(db, 'directorProfiles', user.uid));
    if (dirSnap.exists()) {
      const d = dirSnap.data() as Record<string, unknown>;
      return {
        role: 'director',
        directorProfile: {
          uid: String(d.uid || user.uid),
          email: String(d.email || user.email || ''),
          displayName: String(d.displayName || user.displayName || ''),
          gardenId: String(d.gardenId || ''),
          gardenName: canonicalizeGardenName(String(d.gardenName || '')),
          assignedByUid: String(d.assignedByUid || ''),
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        },
        accessRequest: null,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, dirPath);
  }

  // 4. Check existing /accessRequests/{uid}
  const reqPath = `accessRequests/${user.uid}`;
  try {
    const reqSnap = await getDoc(doc(db, 'accessRequests', user.uid));
    if (reqSnap.exists()) {
      const d = reqSnap.data() as Record<string, unknown>;
      return {
        role: 'pending',
        directorProfile: null,
        accessRequest: {
          uid: String(d.uid || user.uid),
          email: String(d.email || user.email || ''),
          displayName: String(d.displayName || user.displayName || ''),
          requestedGardenId: String(d.requestedGardenId || ''),
          requestedGardenName: canonicalizeGardenName(String(d.requestedGardenName || '')),
          status:
            d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        },
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, reqPath);
  }

  return { role: 'pending', directorProfile: null, accessRequest: null };
}

export async function submitOrUpdateAccessRequest(
  user: User,
  gardenName: string,
): Promise<void> {
  const path = `accessRequests/${user.uid}`;
  const gardenId = slugifyGardenId(gardenName);
  const displayName = (user.displayName || user.email || 'Docente EPA').slice(0, 120);
  const email = (user.email || '').trim().toLowerCase().slice(0, 160);

  try {
    const ref = doc(db, 'accessRequests', user.uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const current = existingSnap.data();
      if (current.status === 'pending') {
        await updateDoc(ref, {
          requestedGardenId: gardenId,
          requestedGardenName: gardenName.slice(0, 140),
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
      return;
    }

    await setDoc(ref, {
      uid: user.uid,
      email,
      displayName,
      requestedGardenId: gardenId,
      requestedGardenName: gardenName.slice(0, 140),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertGardenRbd(gardenName: string, rbd: string): Promise<void> {
  const gardenId = slugifyGardenId(gardenName);
  const path = `gardens/${gardenId}`;
  try {
    await setDoc(doc(db, 'gardens', gardenId), {
      id: gardenId,
      name: gardenName.slice(0, 140),
      rbd: rbd.trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function batchUpsertGardenRbds(
  entries: Array<{ gardenName: string; rbd: string }>,
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const entry of entries) {
      const gardenId = slugifyGardenId(entry.gardenName);
      batch.set(doc(db, 'gardens', gardenId), {
        id: gardenId,
        name: entry.gardenName.slice(0, 140),
        rbd: entry.rbd.trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'gardens');
  }
}

export async function createSuspensionRecordInDb(
  adminUid: string,
  payload: {
    id: string;
    garden: string;
    rbd: string;
    date: string;
    duration: SuspensionDuration;
    type: SuspensionType;
    reason: string;
  },
): Promise<void> {
  const path = `suspensionRecords/${payload.id}`;
  const gardenId = slugifyGardenId(payload.garden);

  try {
    await setDoc(doc(db, 'suspensionRecords', payload.id), {
      id: payload.id,
      gardenId,
      garden: payload.garden.slice(0, 140),
      rbd: payload.rbd.trim().slice(0, 20),
      date: payload.date,
      duration: payload.duration,
      type: payload.type,
      reason: payload.reason.trim().slice(0, 1200),
      evidence: null,
      planning: null,
      createdByUid: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSuspensionRecordInDb(
  recordId: string,
  payload: {
    garden: string;
    rbd: string;
    date: string;
    duration: SuspensionDuration;
    type: SuspensionType;
    reason: string;
  },
): Promise<void> {
  const path = `suspensionRecords/${recordId}`;
  const gardenId = slugifyGardenId(payload.garden);

  try {
    await updateDoc(doc(db, 'suspensionRecords', recordId), {
      gardenId,
      garden: payload.garden.slice(0, 140),
      rbd: payload.rbd.trim().slice(0, 20),
      date: payload.date,
      duration: payload.duration,
      type: payload.type,
      reason: payload.reason.trim().slice(0, 1200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRecordAttachmentMeta(
  recordId: string,
  kind: AttachmentKind,
  meta: StoredFileMeta | null,
): Promise<void> {
  const path = `suspensionRecords/${recordId}`;
  try {
    const payload: Record<string, unknown> = {
      [kind]: meta ? sanitizeAttachmentMeta(meta) : null,
      updatedAt: serverTimestamp(),
    };
    if (kind === 'planning') {
      payload.planningAuthorization = null;
    }
    await updateDoc(doc(db, 'suspensionRecords', recordId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePlanningAuthorization(
  recordId: string,
  authorization: PlanningAuthorization | null,
): Promise<void> {
  const path = `suspensionRecords/${recordId}`;
  try {
    const payload = authorization
      ? {
          status: authorization.status,
          byEmail: authorization.byEmail.trim().toLowerCase().slice(0, 160),
          at: authorization.at.slice(0, 40),
          ...(authorization.note && authorization.note.trim().length > 0
            ? { note: authorization.note.trim().slice(0, 500) }
            : {}),
        }
      : null;

    await updateDoc(doc(db, 'suspensionRecords', recordId), {
      planningAuthorization: payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSuspensionRecordInDb(recordId: string): Promise<void> {
  const path = `suspensionRecords/${recordId}`;
  try {
    await deleteDoc(doc(db, 'suspensionRecords', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAccessManagementData(): Promise<{
  requests: AccessRequestDoc[];
  directors: DirectorProfileDoc[];
  admins: AdminUserDoc[];
}> {
  try {
    const [reqSnap, dirSnap, admSnap] = await Promise.all([
      getDocs(query(collection(db, 'accessRequests'), limit(200))),
      getDocs(query(collection(db, 'directorProfiles'), limit(200))),
      getDocs(query(collection(db, 'admins'), limit(100))),
    ]);

    const requests: AccessRequestDoc[] = reqSnap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        requestedGardenId: String(d.requestedGardenId || ''),
        requestedGardenName: canonicalizeGardenName(String(d.requestedGardenName || '')),
        status:
          d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending',
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });

    const directors: DirectorProfileDoc[] = dirSnap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        gardenId: String(d.gardenId || ''),
        gardenName: canonicalizeGardenName(String(d.gardenName || '')),
        assignedByUid: String(d.assignedByUid || ''),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      };
    });

    const admins: AdminUserDoc[] = admSnap.docs.map((docSnap) => {
      const d = docSnap.data() as Record<string, unknown>;
      return {
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        displayName: String(d.displayName || ''),
        grantedByUid: String(d.grantedByUid || ''),
        createdAt: timestampToIso(d.createdAt),
      };
    });

    return { requests, directors, admins };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessRequests');
  }
}

export async function approveAsDirector(
  adminUid: string,
  request: AccessRequestDoc,
  gardenName: string,
): Promise<void> {
  const gardenId = slugifyGardenId(gardenName);
  try {
    await setDoc(doc(db, 'directorProfiles', request.uid), {
      uid: request.uid,
      email: request.email.toLowerCase(),
      displayName: request.displayName.slice(0, 120),
      gardenId,
      gardenName: gardenName.slice(0, 140),
      assignedByUid: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'accessRequests', request.uid), {
      status: 'approved',
      requestedGardenId: gardenId,
      requestedGardenName: gardenName.slice(0, 140),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `directorProfiles/${request.uid}`);
  }
}

export async function approveAsAdmin(
  adminUid: string,
  request: AccessRequestDoc,
): Promise<void> {
  try {
    await setDoc(doc(db, 'admins', request.uid), {
      uid: request.uid,
      email: request.email.toLowerCase(),
      displayName: request.displayName.slice(0, 120),
      grantedByUid: adminUid,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'accessRequests', request.uid), {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${request.uid}`);
  }
}

export async function rejectAccessRequest(requestUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'accessRequests', requestUid), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accessRequests/${requestUid}`);
  }
}

export async function reassignDirectorGarden(
  adminUid: string,
  director: DirectorProfileDoc,
  gardenName: string,
): Promise<void> {
  const gardenId = slugifyGardenId(gardenName);
  try {
    await updateDoc(doc(db, 'directorProfiles', director.uid), {
      gardenId,
      gardenName: gardenName.slice(0, 140),
      displayName: director.displayName.slice(0, 120),
      assignedByUid: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `directorProfiles/${director.uid}`);
  }
}

export async function revokeDirectorProfile(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'directorProfiles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `directorProfiles/${uid}`);
  }
}

export async function revokeAdminUser(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}

export async function setAdminPermission(
  superAdminUid: string,
  targetEmail: string,
  permission: StoredAdminPermission,
): Promise<void> {
  const emailLower = targetEmail.trim().toLowerCase();
  if (isSuperAdminEmail(emailLower)) {
    throw new Error('No se pueden modificar los permisos de la Encargada principal');
  }
  const docId = getAdminPermissionDocId(emailLower);
  if (!docId) {
    throw new Error('Correo institucional inválido');
  }
  const path = `adminPermissions/${docId}`;
  try {
    const ref = doc(db, 'adminPermissions', docId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        permission,
        updatedByUid: superAdminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        email: emailLower,
        permission,
        updatedByUid: superAdminUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeAdminAccess(
  superAdminUid: string,
  targetEmail: string,
): Promise<void> {
  const emailLower = targetEmail.trim().toLowerCase();
  if (isSuperAdminEmail(emailLower)) {
    throw new Error('No se puede eliminar a la Encargada principal');
  }
  const docId = getAdminPermissionDocId(emailLower);
  if (!docId) {
    throw new Error('Correo institucional inválido');
  }
  const path = `adminPermissions/${docId}`;
  try {
    if (isDefaultManagedAdminEmail(emailLower)) {
      // Legacy default accounts must store 'revoked' so deleting the doc never restores access
      await setAdminPermission(superAdminUid, emailLower, 'revoked');
    } else {
      await deleteDoc(doc(db, 'adminPermissions', docId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importLegacyRecordsToFirestore(
  adminUid: string,
  records: SuspensionRecord[],
): Promise<number> {
  let imported = 0;
  for (const r of records) {
    const safeId = /^[a-zA-Z0-9_\-]+$/.test(r.id) ? r.id : `rec-${Date.now()}-${imported}`;
    const gardenId = slugifyGardenId(r.garden);
    try {
      await setDoc(doc(db, 'suspensionRecords', safeId), {
        id: safeId,
        gardenId,
        garden: r.garden.slice(0, 140),
        rbd: (r.rbd || '').trim().slice(0, 20),
        date: r.date,
        duration: r.duration,
        type: r.type,
        reason: (r.reason || '').trim().slice(0, 1200) || 'Sin observación',
        evidence: sanitizeAttachmentMeta(r.evidence),
        planning: sanitizeAttachmentMeta(r.planning),
        createdByUid: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      imported += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `suspensionRecords/${safeId}`);
    }
  }
  return imported;
}

export function mapFirestoreNotification(
  id: string,
  data: Record<string, unknown>,
): AdminNotificationDoc {
  const readRaw = Array.isArray(data.readByUids) ? data.readByUids : [];
  return {
    id,
    recordId: String(data.recordId || ''),
    gardenId: String(data.gardenId || ''),
    gardenName: canonicalizeGardenName(String(data.gardenName || '')),
    recordDate: String(data.recordDate || ''),
    kind: data.kind === 'planning' ? 'planning' : 'evidence',
    fileName: String(data.fileName || 'documento'),
    uploadedByUid: String(data.uploadedByUid || ''),
    uploadedByEmail: String(data.uploadedByEmail || ''),
    readByUids: readRaw.filter((u): u is string => typeof u === 'string'),
    createdAt: timestampToIso(data.createdAt),
  };
}

export async function createUploadNotification(params: {
  recordId: string;
  gardenName: string;
  recordDate: string;
  kind: AttachmentKind;
  fileName: string;
  uploadedByUid: string;
  uploadedByEmail: string;
}): Promise<void> {
  const safeSuffix = Math.random().toString(36).slice(2, 8);
  const notifId = `notif-${Date.now()}-${safeSuffix}`;
  const gardenId = slugifyGardenId(params.gardenName);
  const path = `notifications/${notifId}`;

  try {
    await setDoc(doc(db, 'notifications', notifId), {
      id: notifId,
      recordId: params.recordId,
      gardenId,
      gardenName: params.gardenName.slice(0, 140),
      recordDate: params.recordDate,
      kind: params.kind,
      fileName: (params.fileName || 'archivo').slice(0, 240),
      uploadedByUid: params.uploadedByUid,
      uploadedByEmail: params.uploadedByEmail.trim().toLowerCase().slice(0, 160),
      readByUids: [],
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(
  notifId: string,
  adminUid: string,
): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      readByUids: arrayUnion(adminUid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(
  unreadNotifIds: string[],
  adminUid: string,
): Promise<void> {
  if (unreadNotifIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const notifId of unreadNotifIds) {
      batch.update(doc(db, 'notifications', notifId), {
        readByUids: arrayUnion(adminUid),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}
