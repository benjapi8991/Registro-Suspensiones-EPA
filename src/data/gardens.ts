import type { GardenStats, SuspensionDuration, SuspensionRecord, SuspensionType } from '../types';

export const ADMIN_DEFAULT_PIN = '2027';
export const DIRECTOR_DEFAULT_PIN = '2026';

export const INSTITUTIONAL_DOMAIN = 'edu.slepaconcagua.gob.cl';
export const SUPER_ADMIN_EMAIL = 'maira.serrano.ponce@edu.slepaconcagua.gob.cl';
export const MANAGED_ADMIN_EMAILS: readonly string[] = [
  'fernanda.toro@edu.slepaconcagua.gob.cl',
  'carola.quilodran.rojas@edu.slepaconcagua.gob.cl',
];
export const AUTHORIZED_ADMIN_EMAILS: readonly string[] = [
  SUPER_ADMIN_EMAIL,
  ...MANAGED_ADMIN_EMAILS,
];

export function isAuthorizedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function isDefaultManagedAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return MANAGED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function getAdminPermissionDocId(email: string): string {
  const lower = email.trim().toLowerCase();
  if (!isInstitutionalEmail(lower)) return '';
  const local = lower.split('@')[0] || '';
  return local.replace(/[^a-z0-9]+/g, '-').slice(0, 128);
}

export const LIMITS = {
  tecnico: 7,
  emergencia: 7,
  caueMonthlyDays: 1,
} as const;

export const GARDENS: readonly string[] = [
  'Sala Cuna y Jardín Infantil Cuncunitas',
  'Sala Cuna y Jardín Infantil Sol Naciente',
  'Sala Cuna y Jardín Infantil Los Pingüinitos',
  'Sala Cuna y Jardín Infantil Rincón de los Angelitos',
  'Sala Cuna y Jardín Infantil Almendritas',
  'Sala Cuna y Jardín Infantil Burbujitas de Colores',
  'Sala Cuna y Jardín Infantil Castillo de Colores',
  'Sala Cuna y Jardín Infantil Conejitos Saltarines',
  'Sala Cuna y Jardín Infantil Pakarín',
  'Sala Cuna y Jardín Infantil Huipu-Peikiññ',
  'Jardín Infantil Millahue',
  'Sala Cuna Antu Yampai',
  'Sala Cuna y Jardín Infantil Pulgarcita',
  'Sala Cuna y Jardín Infantil Castillo de Alegría',
  'Sala Cuna y Jardín Infantil Campanitas de Jahuel',
  'Sala Cuna y Jardín Infantil Tipitín',
  'Sala Cuna y Jardín Infantil Enanitos del Bosque',
  'Sala Cuna y Jardín Infantil Los Enanitos',
  'Sala Cuna y Jardín Infantil Tañi Ruka',
  'Sala Cuna y Jardín Infantil Villa el Sol',
  'Sala Cuna Los Angelitos de San José',
  'Sala Cuna y Jardín Infantil La Casita del Sol',
  'Sala Cuna y Jardín Infantil Mazorquita',
  'Sala Cuna y Jardín Infantil Semillita de Amor',
  'Sala Cuna y Jardín Infantil Los Capullitos',
  'Sala Cuna y Jardín Infantil Las Luciérnagas',
  'Sala Cuna y Jardín Infantil Mirasol',
];

function rawSlugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

// Preserves original Firestore gardenId values so existing records, RBDs,
// directorProfiles, accessRequests, and security rules stay 100% compatible.
const LEGACY_ENTRIES: ReadonlyArray<{ legacyName: string; canonicalName: string; id: string }> = [
  {
    legacyName: 'Jardín Cuncunitas',
    canonicalName: 'Sala Cuna y Jardín Infantil Cuncunitas',
    id: 'jardin-cuncunitas',
  },
  {
    legacyName: 'Jardín Sol Naciente',
    canonicalName: 'Sala Cuna y Jardín Infantil Sol Naciente',
    id: 'jardin-sol-naciente',
  },
  {
    legacyName: 'Jardín los Pingüinitos',
    canonicalName: 'Sala Cuna y Jardín Infantil Los Pingüinitos',
    id: 'jardin-los-pinguinitos',
  },
  {
    legacyName: 'Jardín Rincón de los Angelitos',
    canonicalName: 'Sala Cuna y Jardín Infantil Rincón de los Angelitos',
    id: 'jardin-rincon-de-los-angelitos',
  },
  {
    legacyName: 'Jardín Almendritas',
    canonicalName: 'Sala Cuna y Jardín Infantil Almendritas',
    id: 'jardin-almendritas',
  },
  {
    legacyName: 'Jardín Burbujitas de colores',
    canonicalName: 'Sala Cuna y Jardín Infantil Burbujitas de Colores',
    id: 'jardin-burbujitas-de-colores',
  },
  {
    legacyName: 'Jardín Castillo de Colores',
    canonicalName: 'Sala Cuna y Jardín Infantil Castillo de Colores',
    id: 'jardin-castillo-de-colores',
  },
  {
    legacyName: 'Jardín Conejitos Saltarines',
    canonicalName: 'Sala Cuna y Jardín Infantil Conejitos Saltarines',
    id: 'jardin-conejitos-saltarines',
  },
  {
    legacyName: 'Jardín Infantil Pakarín',
    canonicalName: 'Sala Cuna y Jardín Infantil Pakarín',
    id: 'jardin-infantil-pakarin',
  },
  {
    legacyName: 'Jardín Infantil Huipu-Peikiññ',
    canonicalName: 'Sala Cuna y Jardín Infantil Huipu-Peikiññ',
    id: 'jardin-infantil-huipu-peikinn',
  },
  {
    legacyName: 'Jardín Infantil Millahue',
    canonicalName: 'Jardín Infantil Millahue',
    id: 'jardin-infantil-millahue',
  },
  {
    legacyName: 'Jardín Antu Yampai',
    canonicalName: 'Sala Cuna Antu Yampai',
    id: 'jardin-antu-yampai',
  },
  {
    legacyName: 'Jardín Infantil Pulgarcita',
    canonicalName: 'Sala Cuna y Jardín Infantil Pulgarcita',
    id: 'jardin-infantil-pulgarcita',
  },
  {
    legacyName: 'Jardín Infantil Castillo de Alegría',
    canonicalName: 'Sala Cuna y Jardín Infantil Castillo de Alegría',
    id: 'jardin-infantil-castillo-de-alegria',
  },
  {
    legacyName: 'Jardín Infantil Campanitas de Jahuel',
    canonicalName: 'Sala Cuna y Jardín Infantil Campanitas de Jahuel',
    id: 'jardin-infantil-campanitas-de-jahuel',
  },
  {
    legacyName: 'Jardín Infantil Tipitín',
    canonicalName: 'Sala Cuna y Jardín Infantil Tipitín',
    id: 'jardin-infantil-tipitin',
  },
  {
    legacyName: 'Jardín Infantil Enanitos del Bosque',
    canonicalName: 'Sala Cuna y Jardín Infantil Enanitos del Bosque',
    id: 'jardin-infantil-enanitos-del-bosque',
  },
  {
    legacyName: 'Sala Cuna y Jardín Infantil Los Enanitos',
    canonicalName: 'Sala Cuna y Jardín Infantil Los Enanitos',
    id: 'sala-cuna-y-jardin-infantil-los-enanitos',
  },
  {
    legacyName: 'Sala Cuna y Jardín Infantil Tañi Ruka',
    canonicalName: 'Sala Cuna y Jardín Infantil Tañi Ruka',
    id: 'sala-cuna-y-jardin-infantil-tani-ruka',
  },
  {
    legacyName: 'Sala Cuna y Jardín Infantil Villa el Sol',
    canonicalName: 'Sala Cuna y Jardín Infantil Villa el Sol',
    id: 'sala-cuna-y-jardin-infantil-villa-el-sol',
  },
  {
    legacyName: 'Sala Cuna Los Angelitos de San José',
    canonicalName: 'Sala Cuna Los Angelitos de San José',
    id: 'sala-cuna-los-angelitos-de-san-jose',
  },
  {
    legacyName: 'Jardín Infantil Casita El Sol',
    canonicalName: 'Sala Cuna y Jardín Infantil La Casita del Sol',
    id: 'jardin-infantil-casita-el-sol',
  },
  {
    legacyName: 'Jardín Infantil Mazorquita',
    canonicalName: 'Sala Cuna y Jardín Infantil Mazorquita',
    id: 'jardin-infantil-mazorquita',
  },
  {
    legacyName: 'Jardín Infantil Semillitas de amor',
    canonicalName: 'Sala Cuna y Jardín Infantil Semillita de Amor',
    id: 'jardin-infantil-semillitas-de-amor',
  },
  {
    legacyName: 'Jardín Infantil Los Capullitos',
    canonicalName: 'Sala Cuna y Jardín Infantil Los Capullitos',
    id: 'jardin-infantil-los-capullitos',
  },
  {
    legacyName: 'Jardín Infantil Luciérnagas',
    canonicalName: 'Sala Cuna y Jardín Infantil Las Luciérnagas',
    id: 'jardin-infantil-luciernagas',
  },
  {
    legacyName: 'Jardín Mirasol',
    canonicalName: 'Sala Cuna y Jardín Infantil Mirasol',
    id: 'jardin-mirasol',
  },
];

const GARDEN_ID_BY_SLUG: Record<string, string> = {};
const GARDEN_CANONICAL_BY_SLUG: Record<string, string> = {};
const GARDEN_CANONICAL_BY_ID: Record<string, string> = {};

for (const entry of LEGACY_ENTRIES) {
  const legacySlug = rawSlugify(entry.legacyName);
  const canonicalSlug = rawSlugify(entry.canonicalName);
  GARDEN_ID_BY_SLUG[legacySlug] = entry.id;
  GARDEN_ID_BY_SLUG[canonicalSlug] = entry.id;
  GARDEN_CANONICAL_BY_SLUG[legacySlug] = entry.canonicalName;
  GARDEN_CANONICAL_BY_SLUG[canonicalSlug] = entry.canonicalName;
  GARDEN_CANONICAL_BY_ID[entry.id] = entry.canonicalName;
}

// Keep previous spellings mapped to the corrected canonical names and stable IDs
const PREVIOUS_NAME_ALIASES: ReadonlyArray<{ alias: string; canonicalName: string; id: string }> = [
  {
    alias: 'Sala Cuna y Jardín Infantil Semillitas de Amor',
    canonicalName: 'Sala Cuna y Jardín Infantil Semillita de Amor',
    id: 'jardin-infantil-semillitas-de-amor',
  },
  {
    alias: 'Sala Cuna y Jardín Infantil Casita El Sol',
    canonicalName: 'Sala Cuna y Jardín Infantil La Casita del Sol',
    id: 'jardin-infantil-casita-el-sol',
  },
  {
    alias: 'Sala Cuna y Jardín Infantil Luciérnagas',
    canonicalName: 'Sala Cuna y Jardín Infantil Las Luciérnagas',
    id: 'jardin-infantil-luciernagas',
  },
];

for (const item of PREVIOUS_NAME_ALIASES) {
  const aliasSlug = rawSlugify(item.alias);
  GARDEN_ID_BY_SLUG[aliasSlug] = item.id;
  GARDEN_CANONICAL_BY_SLUG[aliasSlug] = item.canonicalName;
}

export function canonicalizeGardenName(name: string): string {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  return GARDEN_CANONICAL_BY_SLUG[rawSlugify(trimmed)] || trimmed;
}

export function getGardenNameById(gardenId: string): string {
  return GARDEN_CANONICAL_BY_ID[gardenId] || '';
}

export const DEFAULT_RBDS: Record<string, string> = {
  'Jardín Infantil Millahue': '33669',
};

export function slugifyGardenId(name: string): string {
  const slug = rawSlugify(name);
  return GARDEN_ID_BY_SLUG[slug] || slug;
}

export function isInstitutionalEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return /^[^@]+@edu\.slepaconcagua\.gob\.cl$/i.test(email.trim());
}

export function getDayValue(duration: SuspensionDuration): number {
  return duration === 'medio' ? 0.5 : 1;
}

export function formatDateCL(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export type SuspensionDateStatus = 'past' | 'today' | 'upcoming';

export function getSuspensionDateStatus(isoDate: string): SuspensionDateStatus {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'upcoming';
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (isoDate < todayIso) return 'past';
  if (isoDate === todayIso) return 'today';
  return 'upcoming';
}

export function getMonthKey(isoDate: string): string {
  if (!isoDate || isoDate.length < 7) return '';
  return isoDate.slice(0, 7);
}

export function getTypeLabel(type: SuspensionType): string {
  if (type === 'emergencia') return 'Emergencia';
  if (type === 'tecnico') return 'Cap. / Trabajo Técnico Pedagógico';
  return 'CAUE';
}

export function getTypeShortLabel(type: SuspensionType): string {
  if (type === 'emergencia') return 'Emergencia';
  if (type === 'tecnico') return 'Cap. / TTP';
  return 'CAUE';
}

export function getDurationLabel(duration: SuspensionDuration): string {
  return duration === 'medio' ? 'Medio día' : 'Día completo';
}

export function getGardenStats(records: SuspensionRecord[], gardenName: string): GardenStats {
  const list = records.filter((r) => r.garden === gardenName);
  let capUsed = 0;
  let emgUsed = 0;
  let caueCount = 0;
  let caueDaysUsed = 0;

  for (const r of list) {
    const val = getDayValue(r.duration);
    if (r.type === 'tecnico') {
      capUsed += val;
    } else if (r.type === 'emergencia') {
      emgUsed += val;
    } else if (r.type === 'caue') {
      caueCount += 1;
      caueDaysUsed += val;
    }
  }

  return {
    capUsed,
    capLeft: Math.max(0, LIMITS.tecnico - capUsed),
    emgUsed,
    emgLeft: Math.max(0, LIMITS.emergencia - emgUsed),
    caueCount,
    caueDaysUsed,
    total: list.length,
  };
}

export function getCaueMonthlyDaysUsed(
  records: SuspensionRecord[],
  gardenName: string,
  isoDate: string,
  excludeRecordId?: string,
): number {
  const month = getMonthKey(isoDate);
  if (!gardenName || !month) return 0;

  return records.reduce((sum, r) => {
    if (r.id === excludeRecordId) return sum;
    if (r.garden !== gardenName || r.type !== 'caue') return sum;
    if (getMonthKey(r.date) !== month) return sum;
    return sum + getDayValue(r.duration);
  }, 0);
}

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatBalanceNumber(val: number): string {
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}
