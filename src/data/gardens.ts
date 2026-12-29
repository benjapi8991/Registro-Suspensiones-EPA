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

export function getAdminPermissionDocId(email: string): string {
  const lower = email.trim().toLowerCase();
  if (lower === 'fernanda.toro@edu.slepaconcagua.gob.cl') return 'fernanda-toro';
  if (lower === 'carola.quilodran.rojas@edu.slepaconcagua.gob.cl') return 'carola-quilodran-rojas';
  return '';
}

export const LIMITS = {
  tecnico: 7,
  emergencia: 7,
  caueMonthlyDays: 1,
} as const;

export const GARDENS: readonly string[] = [
  'Jardín Cuncunitas',
  'Jardín Sol Naciente',
  'Jardín los Pingüinitos',
  'Jardín Rincón de los Angelitos',
  'Jardín Almendritas',
  'Jardín Burbujitas de colores',
  'Jardín Castillo de Colores',
  'Jardín Conejitos Saltarines',
  'Jardín Infantil Pakarín',
  'Jardín Infantil Huipu-Peikiññ',
  'Jardín Infantil Millahue',
  'Jardín Antu Yampai',
  'Jardín Infantil Pulgarcita',
  'Jardín Infantil Castillo de Alegría',
  'Jardín Infantil Campanitas de Jahuel',
  'Jardín Infantil Tipitín',
  'Jardín Infantil Enanitos del Bosque',
  'Sala Cuna y Jardín Infantil Los Enanitos',
  'Sala Cuna y Jardín Infantil Tañi Ruka',
  'Sala Cuna y Jardín Infantil Villa el Sol',
  'Sala Cuna Los Angelitos de San José',
  'Jardín Infantil Casita El Sol',
  'Jardín Infantil Mazorquita',
  'Jardín Infantil Semillitas de amor',
  'Jardín Infantil Los Capullitos',
  'Jardín Infantil Luciérnagas',
  'Jardín Mirasol',
];

export const DEFAULT_RBDS: Record<string, string> = {
  'Jardín Infantil Millahue': '33669',
};

export function slugifyGardenId(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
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
