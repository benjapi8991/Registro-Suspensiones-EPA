import { canonicalizeGardenName, DEFAULT_RBDS } from '../data/gardens';
import type { BackupPayload, PinStore, SuspensionRecord } from '../types';
import { hashPin } from './crypto';

const STORAGE_RECORDS_KEY = 'epa_slep_aconcagua_records_2027_v2';
const STORAGE_RBDS_KEY = 'epa_slep_aconcagua_rbds_2027_v2';
const STORAGE_PIN_STORE_KEY = 'epa_slep_aconcagua_pin_hashes_2027_v1';
const LEGACY_PINS_KEY = 'epa_slep_aconcagua_pins_2027_v2';

const IDB_NAME = 'epa_slep_aconcagua_files_2027';
const IDB_VERSION = 1;
const IDB_STORE = 'attachments';

export interface StoredFileBlob {
  id: string;
  name: string;
  type: string;
  data: string; // data URL
  updatedAt: string;
}

function openFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Error abriendo IndexedDB'));
  });
}

export async function saveAttachmentBlob(file: StoredFileBlob): Promise<void> {
  const db = await openFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(file);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Error guardando archivo'));
    };
  });
}

export async function getAttachmentBlob(fileId: string): Promise<StoredFileBlob | null> {
  const db = await openFileDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(fileId);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as StoredFileBlob) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Error leyendo archivo'));
    };
  });
}

export async function deleteAttachmentBlob(fileId: string): Promise<void> {
  try {
    const db = await openFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(fileId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Error eliminando archivo'));
      };
    });
  } catch {
    // Non-fatal cleanup error
  }
}

export async function getAllAttachmentBlobs(): Promise<Record<string, StoredFileBlob>> {
  try {
    const db = await openFileDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        db.close();
        const result: Record<string, StoredFileBlob> = {};
        for (const item of (req.result as StoredFileBlob[]) ?? []) {
          result[item.id] = item;
        }
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error('Error leyendo archivos'));
      };
    });
  } catch {
    return {};
  }
}

export function loadRecords(): SuspensionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecords(records: SuspensionRecord[]): void {
  localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(records));
}

export function loadRbds(): Record<string, string> {
  try {
    const raw = localStorage.getItem(STORAGE_RBDS_KEY);
    if (!raw) return { ...DEFAULT_RBDS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const merged: Record<string, string> = { ...DEFAULT_RBDS };
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') {
          merged[canonicalizeGardenName(k)] = v;
        }
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_RBDS };
  }
}

export function saveRbds(rbds: Record<string, string>): void {
  localStorage.setItem(STORAGE_RBDS_KEY, JSON.stringify(rbds));
}

export function loadPinStore(): PinStore {
  try {
    const raw = localStorage.getItem(STORAGE_PIN_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PinStore;
      if (parsed && typeof parsed === 'object') {
        return {
          admin: parsed.admin,
          directors: parsed.directors && typeof parsed.directors === 'object' ? parsed.directors : {},
        };
      }
    }
  } catch {
    // ignore corrupted store
  }
  return { directors: {} };
}

export function savePinStore(pinStore: PinStore): void {
  localStorage.setItem(STORAGE_PIN_STORE_KEY, JSON.stringify(pinStore));
}

/** Migrates plaintext director PINs saved by the original HTML app to salted SHA-256 hashes. */
export async function migrateLegacyPlaintextPins(): Promise<PinStore> {
  const current = loadPinStore();
  try {
    const legacyRaw = localStorage.getItem(LEGACY_PINS_KEY);
    if (!legacyRaw) return current;
    const legacyPins = JSON.parse(legacyRaw) as Record<string, string>;
    if (legacyPins && typeof legacyPins === 'object') {
      let changed = false;
      for (const [garden, pin] of Object.entries(legacyPins)) {
        if (typeof pin === 'string' && pin.trim().length >= 4 && !current.directors[garden]) {
          current.directors[garden] = await hashPin(pin);
          changed = true;
        }
      }
      if (changed) {
        savePinStore(current);
      }
      localStorage.removeItem(LEGACY_PINS_KEY);
    }
  } catch {
    // ignore migration errors
  }
  return current;
}

/** Moves any inline base64 data inside legacy record objects into IndexedDB so localStorage stays lean. */
export async function migrateInlineRecordFiles(
  records: SuspensionRecord[],
): Promise<{ records: SuspensionRecord[]; migrated: boolean }> {
  let migrated = false;
  const next = await Promise.all(
    records.map(async (rec) => {
      let updated = rec;
      for (const kind of ['evidence', 'planning'] as const) {
        const meta = updated[kind];
        if (meta && meta.data && !meta.fileId) {
          const fileId = `${rec.id}-${kind}`;
          try {
            await saveAttachmentBlob({
              id: fileId,
              name: meta.name,
              type: meta.type || 'application/octet-stream',
              data: meta.data,
              updatedAt: new Date().toISOString(),
            });
            const { data: _ignored, ...rest } = meta;
            updated = {
              ...updated,
              [kind]: {
                ...rest,
                fileId,
              },
            };
            migrated = true;
          } catch {
            // Keep original if IndexedDB fails
          }
        }
      }
      return updated;
    }),
  );

  if (migrated) {
    saveRecords(next);
  }
  return { records: next, migrated };
}

export async function buildFullBackupPayload(
  records: SuspensionRecord[],
  rbds: Record<string, string>,
  pinStore: PinStore,
): Promise<BackupPayload> {
  const blobs = await getAllAttachmentBlobs();
  const files: Record<string, { name: string; type: string; data: string }> = {};
  for (const [id, blob] of Object.entries(blobs)) {
    files[id] = { name: blob.name, type: blob.type, data: blob.data };
  }

  return {
    version: 3,
    exportedAt: new Date().toISOString(),
    records,
    rbds,
    pinStore,
    files,
  };
}

export async function restoreFromBackupPayload(
  data: BackupPayload,
): Promise<{ records: SuspensionRecord[]; rbds: Record<string, string>; pinStore: PinStore }> {
  if (!data || !Array.isArray(data.records)) {
    throw new Error('El archivo de respaldo no es válido.');
  }

  // Restore IndexedDB blobs if present
  if (data.files && typeof data.files === 'object') {
    for (const [id, blob] of Object.entries(data.files)) {
      if (blob && typeof blob.data === 'string') {
        await saveAttachmentBlob({
          id,
          name: blob.name || 'archivo',
          type: blob.type || 'application/octet-stream',
          data: blob.data,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }

  // Migrate any inline base64 attachments from legacy backups into IndexedDB
  const { records: rawRecords } = await migrateInlineRecordFiles(data.records);
  const records = rawRecords.map((r) => ({
    ...r,
    garden: canonicalizeGardenName(r.garden),
  }));

  const rbds: Record<string, string> = { ...DEFAULT_RBDS };
  if (data.rbds && typeof data.rbds === 'object') {
    for (const [k, v] of Object.entries(data.rbds)) {
      if (typeof v === 'string') {
        rbds[canonicalizeGardenName(k)] = v;
      }
    }
  }

  let pinStore: PinStore = loadPinStore();
  if (data.pinStore && typeof data.pinStore === 'object') {
    pinStore = {
      admin: data.pinStore.admin,
      directors:
        data.pinStore.directors && typeof data.pinStore.directors === 'object'
          ? data.pinStore.directors
          : {},
    };
  } else if (data.pins && typeof data.pins === 'object') {
    const directors: PinStore['directors'] = { ...pinStore.directors };
    for (const [garden, pin] of Object.entries(data.pins)) {
      if (typeof pin === 'string' && pin.trim().length >= 4) {
        directors[garden] = await hashPin(pin);
      }
    }
    pinStore = { ...pinStore, directors };
  }

  saveRecords(records);
  saveRbds(rbds);
  savePinStore(pinStore);

  return { records, rbds, pinStore };
}

export function triggerDataUrlDownload(dataUrl: string, filename: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
  }, 150);
}
