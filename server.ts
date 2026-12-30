import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import nodemailer from 'nodemailer';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB binary limit

const INSTITUTIONAL_EMAIL_DOMAIN = 'edu.slepaconcagua.gob.cl';
const NOTIFICATION_EMAIL_RECIPIENTS = [
  'maira.serrano.ponce@edu.slepaconcagua.gob.cl',
  'fernanda.toro@edu.slepaconcagua.gob.cl',
  'primera.infancia@edu.slepaconcagua.gob.cl',
] as const;

type NotificationEventType = 'access_request' | 'planning_upload' | 'evidence_upload';

function loadFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: unknown };
    return typeof raw.projectId === 'string' ? raw.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const firebaseAdminApp = FIREBASE_PROJECT_ID
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: FIREBASE_PROJECT_ID })
  : null;

const emailRateMap = new Map<string, number[]>();
const emailDedupeMap = new Map<string, number>();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHeaderBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function formatDateChile(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function buildSafeAppUrl(): string {
  const candidate = (process.env.APP_URL || '').trim();
  if (/^https?:\/\/[^\s]+$/i.test(candidate)) {
    return candidate;
  }
  return '';
}

function checkEmailRateAndDedupe(uid: string, dedupeKey: string): 'ok' | 'deduped' | 'rate_limited' {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const dedupeMs = 60 * 1000;

  if (emailRateMap.size > 500) {
    for (const [k, stamps] of emailRateMap) {
      const fresh = stamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) emailRateMap.delete(k);
      else emailRateMap.set(k, fresh);
    }
  }
  if (emailDedupeMap.size > 500) {
    for (const [k, ts] of emailDedupeMap) {
      if (now - ts >= dedupeMs) emailDedupeMap.delete(k);
    }
  }

  const lastSame = emailDedupeMap.get(dedupeKey);
  if (lastSame && now - lastSame < dedupeMs) {
    return 'deduped';
  }

  const recent = (emailRateMap.get(uid) || []).filter((t) => now - t < windowMs);
  if (recent.length >= 10) {
    return 'rate_limited';
  }

  recent.push(now);
  emailRateMap.set(uid, recent);
  emailDedupeMap.set(dedupeKey, now);
  return 'ok';
}

function buildNotificationEmailContent(params: {
  eventType: NotificationEventType;
  actorEmail: string;
  actorName: string;
  gardenName: string;
  recordDate: string;
  fileName: string;
}): { subject: string; text: string; html: string } {
  const safeGarden = stripHeaderBreaks(params.gardenName);
  const safeActorName = stripHeaderBreaks(params.actorName || params.actorEmail);
  const safeActorEmail = stripHeaderBreaks(params.actorEmail);
  const safeFileName = stripHeaderBreaks(params.fileName);
  const formattedDate = params.recordDate ? formatDateChile(params.recordDate) : '';
  const appUrl = buildSafeAppUrl();
  const timestampLabel = new Date().toLocaleString('es-CL', {
    timeZone: 'America/Santiago',
    dateStyle: 'short',
    timeStyle: 'short',
  });

  let badge = 'Aviso de la Plataforma';
  let subject = `[Suspensiones 2027] Notificación — ${safeGarden}`;
  let heading = 'Nueva notificación';
  let intro = 'Se registró una nueva acción en la plataforma Seguimiento de Suspensiones 2027.';

  if (params.eventType === 'access_request') {
    badge = 'Validación de acceso';
    subject = `[Suspensiones 2027] Solicitud de acceso — ${safeGarden}`;
    heading = 'Nueva solicitud de validación de acceso';
    intro = 'Una directora ingresó a la plataforma y solicitó validar su acceso institucional.';
  } else if (params.eventType === 'planning_upload') {
    badge = 'Planificación subida';
    subject = `[Suspensiones 2027] Nueva planificación — ${safeGarden}${formattedDate ? ` (${formattedDate})` : ''}`;
    heading = 'Se subió una nueva planificación';
    intro =
      'Una directora subió una planificación visada por la página web. Ingresa a la plataforma para revisarla y autorizarla o no autorizarla.';
  } else if (params.eventType === 'evidence_upload') {
    badge = 'Evidencia subida';
    subject = `[Suspensiones 2027] Nueva evidencia — ${safeGarden}${formattedDate ? ` (${formattedDate})` : ''}`;
    heading = 'Se subió una nueva evidencia';
    intro = 'Una directora adjuntó nueva evidencia de respaldo a un registro de suspensión.';
  }

  const rows: Array<[string, string]> = [
    ['Jardín Infantil', safeGarden],
    ['Directora / Usuario', safeActorName ? `${safeActorName} (${safeActorEmail})` : safeActorEmail],
  ];
  if (formattedDate) rows.push(['Fecha de suspensión', formattedDate]);
  if (safeFileName) rows.push(['Archivo adjunto', safeFileName]);
  rows.push(['Fecha y hora del aviso', timestampLabel]);

  const textLines = [
    heading,
    '',
    intro,
    '',
    ...rows.map(([label, val]) => `- ${label}: ${val}`),
    ...(appUrl ? ['', `Ingresar a la plataforma: ${appUrl}`] : []),
    '',
    'Servicio Local de Educación Pública de Aconcagua — Seguimiento de Suspensiones 2027',
  ];

  const htmlRows = rows
    .map(
      ([label, val]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#475569;font-weight:600;width:180px;">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(val)}</td></tr>`,
    )
    .join('');

  const ctaHtml = appUrl
    ? `<p style="margin:20px 0 0;"><a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 18px;border-radius:8px;">Abrir plataforma</a></p>`
    : '';

  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
      <div style="background:#1e3a8a;padding:16px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.85;">${escapeHtml(badge)}</div>
        <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;">${escapeHtml(heading)}</h1>
      </div>
      <div style="padding:20px 24px;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">${escapeHtml(intro)}</p>
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          ${htmlRows}
        </table>
        ${ctaHtml}
      </div>
      <div style="padding:12px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
        Aviso automático — Seguimiento de Suspensiones 2027 · Servicio Local de Educación Pública de Aconcagua
      </div>
    </div>
  </body></html>`;

  return { subject, text: textLines.join('\n'), html };
}

async function deliverNotificationEmail(email: {
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; provider?: string; reason?: string }> {
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const configuredFrom = (process.env.EMAIL_FROM || '').trim();

  if (resendApiKey) {
    const fromAddr = configuredFrom || 'onboarding@resend.dev';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [...NOTIFICATION_EMAIL_RECIPIENTS],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
    });
    if (!resp.ok) {
      return { sent: false, provider: 'resend', reason: `provider_http_${resp.status}` };
    }
    return { sent: true, provider: 'resend' };
  }

  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  if (smtpHost && smtpUser && smtpPass) {
    const smtpPort = Number(process.env.SMTP_PORT) || 587;
    const smtpSecure = smtpPort === 465 || process.env.SMTP_SECURE === 'true';
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpSecure,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({
      from: configuredFrom || smtpUser,
      to: NOTIFICATION_EMAIL_RECIPIENTS.join(', '),
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    return { sent: true, provider: 'smtp' };
  }

  return { sent: false, reason: 'email_provider_not_configured' };
}

type Modality = 'A' | 'B';
type CriterionStatus = 'cumple' | 'no_cumple' | 'informativo';

interface ReviewCriterion {
  id: string;
  title: string;
  required: boolean;
  status: CriterionStatus;
  detail: string;
}

const SPANISH_MONTHS: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

const GARDEN_STOPWORDS = new Set([
  'jardin',
  'infantil',
  'sala',
  'cuna',
  'escuela',
  'establecimiento',
  'vtf',
  'slep',
  'el',
  'la',
  'los',
  'las',
  'de',
  'del',
  'y',
  'en',
]);

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatMinutes(total: number): string {
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function formatDurationMinutes(diff: number): string {
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h > 0 && m > 0) return `${h} h ${m} min`;
  if (h > 0) return `${h} ${h === 1 ? 'hora' : 'horas'}`;
  return `${m} min`;
}

interface TimeBlock {
  start: number;
  end: number;
  raw: string;
}

function parseTimeRanges(text: string): TimeBlock[] {
  const re =
    /\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:hrs?\.?|h\.?)?\s*(?:-|–|—|a|hasta)\s*([01]?\d|2[0-3]):([0-5]\d)\s*(?:hrs?\.?|h\.?)?\b/gi;
  const blocks: TimeBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const start = Number(match[1]) * 60 + Number(match[2]);
    const end = Number(match[3]) * 60 + Number(match[4]);
    blocks.push({ start, end, raw: `${formatMinutes(start)}–${formatMinutes(end)}` });
  }
  return blocks;
}

function parseSingleTimes(text: string): number[] {
  const re = /\b([01]?\d|2[0-3]):([0-5]\d)\b/g;
  const seen = new Set<number>();
  const times: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const mins = Number(match[1]) * 60 + Number(match[2]);
    if (!seen.has(mins)) {
      seen.add(mins);
      times.push(mins);
    }
  }
  return times.sort((a, b) => a - b);
}

interface ParsedDate {
  day: number;
  month: number;
  year: number | null;
  raw: string;
}

function extractDates(norm: string): ParsedDate[] {
  const results: ParsedDate[] = [];

  // e.g. "15 de mayo de 2027" or "15 de mayo"
  const textRe =
    /\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+(?:de|del)\s+(\d{4}))?\b/g;
  let m: RegExpExecArray | null;
  while ((m = textRe.exec(norm)) !== null) {
    results.push({
      day: Number(m[1]),
      month: SPANISH_MONTHS[m[2]],
      year: m[3] ? Number(m[3]) : null,
      raw: m[0],
    });
  }

  // e.g. "15/05/2027" or "15-05-2027"
  const dmyRe = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g;
  while ((m = dmyRe.exec(norm)) !== null) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      results.push({ day, month, year, raw: m[0] });
    }
  }

  // e.g. "2027-05-15"
  const isoRe = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  while ((m = isoRe.exec(norm)) !== null) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      results.push({ day, month, year, raw: m[0] });
    }
  }

  return results;
}

function sliceSection(norm: string, startRe: RegExp, endRe: RegExp): string {
  const startMatch = norm.match(startRe);
  if (!startMatch || startMatch.index === undefined) return '';
  const fromStart = norm.slice(startMatch.index);
  const searchAfter = Math.min(fromStart.length, startMatch[0].length + 4);
  const endRel = fromStart.slice(searchAfter).search(endRe);
  return endRel !== -1 ? fromStart.slice(0, searchAfter + endRel) : fromStart;
}

function hasTemplatePlaceholder(text: string): boolean {
  return (
    /\[(?:nombre|dia|mes|ano|año|fecha|lugar|direccion|recinto|horario|completar|indicar|escribir|xxx|inserte|agregar)[^\]]{0,35}\]/i.test(
      text,
    ) || /_{5,}/.test(text)
  );
}

function extractGardenTokens(gardenName: string): string[] {
  const norm = normalizeText(gardenName);
  return norm
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !GARDEN_STOPWORDS.has(tok));
}

function countBusinessDaysUntil(targetDateStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDateStr)) return null;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [y, m, d] = targetDateStr.split('-').map(Number);
  const end = new Date(y, m - 1, d);
  if (Number.isNaN(end.getTime())) return null;

  const sign = end >= start ? 1 : -1;
  const current = new Date(sign === 1 ? start : end);
  const finish = sign === 1 ? end : start;
  let days = 0;

  while (current < finish) {
    current.setDate(current.getDate() + 1);
    const dow = current.getDay();
    if (dow !== 0 && dow !== 6) {
      days += 1;
    }
  }
  return sign * days;
}

function detectMimeType(fileName: string, providedMime: string): string {
  const mime = (providedMime || '').trim().toLowerCase();
  const lower = (fileName || '').trim().toLowerCase();

  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'application/pdf';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lower.endsWith('.docx')
  ) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (mime === 'application/msword' || lower.endsWith('.doc')) {
    return 'application/msword';
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower)) {
    return 'image/*';
  }
  return mime || 'application/octet-stream';
}

function extractBase64Payload(raw: string): string {
  const trimmed = raw.trim();
  const commaIdx = trimmed.indexOf(',');
  if (trimmed.startsWith('data:') && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjsLib.getDocument({
    data,
    useSystemFonts: true,
    disableFontFace: true,
  });
  try {
    const doc = await loadingTask.promise;
    const chunks: string[] = [];
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ');
      chunks.push(pageText);
    }
    return chunks.join('\n').trim();
  } finally {
    await loadingTask.destroy();
  }
}

function evaluateModality(
  rawText: string,
  norm: string,
  headerSlice: string,
  declared: Modality,
): ReviewCriterion {
  const searchScope = headerSlice.length >= 60 ? headerSlice : norm;

  const outsidePatterns = [
    /fuera del establecimiento/,
    /fuera del jardin/,
    /recinto externo/,
    /salida tecnica/,
    /modalidad\s*a\b/,
  ];
  const insidePatterns = [
    /dentro del establecimiento/,
    /dentro del jardin/,
    /planificacion interna/,
    /modalidad\s*b\b/,
  ];

  const mentionsOutside = outsidePatterns.some((re) => re.test(searchScope));
  const mentionsInside = insidePatterns.some((re) => re.test(searchScope));

  const rawHeader = rawText.slice(0, Math.min(rawText.length, 2500));
  const outsideChecked =
    /(?:[☑☒✓✔✗✘]|\[x\]|\(x\))\s*fuera del establecimiento/i.test(rawHeader) ||
    /(?:[☑☒✓✔✗✘]|\[x\]|\(x\))\s*fuera del jard[ií]n/i.test(rawHeader) ||
    /modalidad\s*[:\-]?\s*(?:modalidad\s*a\b|fuera del establecimiento)/i.test(rawHeader);
  const insideChecked =
    /(?:[☑☒✓✔✗✘]|\[x\]|\(x\))\s*dentro del establecimiento/i.test(rawHeader) ||
    /(?:[☑☒✓✔✗✘]|\[x\]|\(x\))\s*dentro del jard[ií]n/i.test(rawHeader) ||
    /modalidad\s*[:\-]?\s*(?:modalidad\s*b\b|dentro del establecimiento)/i.test(rawHeader);

  const declaredLabel =
    declared === 'A'
      ? 'Modalidad A (Fuera del establecimiento)'
      : 'Modalidad B (Dentro del establecimiento)';

  let detected: 'A' | 'B' | 'ambigua' | 'ninguna' = 'ninguna';
  if (outsideChecked && !insideChecked) detected = 'A';
  else if (insideChecked && !outsideChecked) detected = 'B';
  else if (mentionsOutside && mentionsInside) detected = 'ambigua';
  else if (mentionsOutside) detected = 'A';
  else if (mentionsInside) detected = 'B';

  if (detected === declared) {
    return {
      id: 'modalidad',
      title: 'Modalidad de la Jornada (A o B)',
      required: true,
      status: 'cumple',
      detail: `Modalidad verificada: corresponde a ${declaredLabel}, coherente con tu selección.`,
    };
  }

  if (detected === 'ambigua') {
    return {
      id: 'modalidad',
      title: 'Modalidad de la Jornada (A o B)',
      required: true,
      status: 'no_cumple',
      detail: `Aparecen ambas modalidades sin marcar claramente cuál aplica. Deja escrita o marcada únicamente "${declared === 'A' ? 'Modalidad A: Fuera del establecimiento' : 'Modalidad B: Dentro del establecimiento'}" (ej.: con [X]).`,
    };
  }

  if (detected === 'ninguna') {
    return {
      id: 'modalidad',
      title: 'Modalidad de la Jornada (A o B)',
      required: true,
      status: 'no_cumple',
      detail: `No se identificó la modalidad en los datos generales. Indica explícitamente "${declared === 'A' ? 'Modalidad A — Fuera del establecimiento' : 'Modalidad B — Dentro del establecimiento'}".`,
    };
  }

  return {
    id: 'modalidad',
    title: 'Modalidad de la Jornada (A o B)',
    required: true,
    status: 'no_cumple',
    detail: `Elegiste ${declaredLabel}, pero el documento indica Modalidad ${detected}. Deben coincidir exactamente.`,
  };
}

function evaluatePlanningDocument(
  rawText: string,
  modality: Modality,
  gardenName: string,
  suspensionDate: string,
): {
  approved: boolean;
  modalityDetected: string;
  summary: string;
  criteria: ReviewCriterion[];
} {
  const norm = normalizeText(rawText);
  const criteria: ReviewCriterion[] = [];

  // Extract header / Datos Generales slice (before Fundamentación / Objetivo / Cronograma)
  const headerEndIdx = norm.search(
    /\b(?:\d+\.\s*)?(?:fundamentacion|justificacion|antecedentes|objetivo general|cronograma)\b/,
  );
  const headerNorm = headerEndIdx > 0 ? norm.slice(0, headerEndIdx) : norm.slice(0, 1500);
  const headerRaw = rawText.slice(0, Math.min(rawText.length, headerNorm.length + 200));

  // 1. Datos Generales del Establecimiento (estricto: sin plantillas + coincidencia de jardín/fecha/dirección/rango horario)
  const datosIssues: string[] = [];

  if (hasTemplatePlaceholder(headerRaw)) {
    datosIssues.push(
      'quedan campos de plantilla sin completar (corchetes "[...]" o líneas en blanco)',
    );
  }

  const hasEstabLabel = /(establecimiento|jardin infantil|sala cuna|jardin\s+[a-z]{3,})/.test(
    headerNorm,
  );
  if (!hasEstabLabel) {
    datosIssues.push('nombre del establecimiento');
  } else if (gardenName) {
    const tokens = extractGardenTokens(gardenName);
    const hasGardenMatch =
      tokens.length === 0 || tokens.some((tok) => headerNorm.includes(tok));
    if (!hasGardenMatch) {
      datosIssues.push(
        `el nombre del jardín en el documento no coincide con "${gardenName}"`,
      );
    }
  }

  // Date presence + cross-check with platform suspensionDate
  const hasFechaLabel = /fecha/.test(headerNorm);
  const headerDates = extractDates(headerNorm);
  if (!hasFechaLabel || headerDates.length === 0) {
    datosIssues.push('fecha completa de la actividad (ej.: 15 de mayo de 2027 o 15/05/2027)');
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(suspensionDate)) {
    const [sy, sm, sd] = suspensionDate.split('-').map(Number);
    const matchesRegistered = headerDates.some(
      (d) => d.day === sd && d.month === sm && (d.year === null || d.year === sy),
    );
    if (!matchesRegistered) {
      datosIssues.push(
        `la fecha del documento (${headerDates[0].raw}) no coincide con la fecha registrada (${String(sd).padStart(2, '0')}/${String(sm).padStart(2, '0')}/${sy})`,
      );
    }
  }

  // Lugar / Dirección check
  const hasLugarField = /(?:lugar|recinto|direccion|salon|hotel|dependencias|sede)/.test(
    headerNorm,
  );
  const lugarSnippetMatch = headerNorm.match(
    /(?:lugar|recinto|direccion)[:\s\-]+([^.;\n]{0,120})/,
  );
  const lugarSnippet = (lugarSnippetMatch?.[1] || '').trim();
  const lugarIsEmptyOrVague =
    /(por confirmar|por definir|pendiente|a confirmar)/.test(lugarSnippet) ||
    (Boolean(lugarSnippetMatch) && lugarSnippet.length < 6);

  if (!hasLugarField || lugarIsEmptyOrVague) {
    datosIssues.push(
      modality === 'A'
        ? 'dirección o recinto exacto fuera del establecimiento'
        : 'lugar específico de realización',
    );
  } else if (modality === 'A') {
    const hasExternalSpecifics =
      /(calle|av\.?|avenida|pasaje|camino|parcela|km|n°|#|hotel|centro|salon|complejo|cabana|casa|hosteria|sede|recinto|\d{2,})/.test(
        headerNorm,
      );
    if (!hasExternalSpecifics) {
      datosIssues.push(
        'en Modalidad A debes especificar el nombre del recinto y/o dirección exacta (calle, avenida, número, km o nombre del lugar)',
      );
    }
  }

  // Horario general must be a start–end range >= 180 min
  const headerRanges = parseTimeRanges(headerNorm);
  const validJornadaRange = headerRanges.find((r) => r.end > r.start && r.end - r.start >= 180);
  if (!/horario/.test(headerNorm) || !validJornadaRange) {
    datosIssues.push(
      'horario completo con hora de inicio y término (ej.: 08:30 a 16:30 hrs.)',
    );
  }

  criteria.push({
    id: 'datos_generales',
    title: 'Datos Generales del Establecimiento',
    required: true,
    status: datosIssues.length === 0 ? 'cumple' : 'no_cumple',
    detail:
      datosIssues.length === 0
        ? `Datos completos y coincidentes${gardenName ? ` (${gardenName})` : ''}, horario ${formatMinutes(validJornadaRange!.start)}–${formatMinutes(validJornadaRange!.end)}.`
        : `Observaciones en Datos Generales: ${datosIssues.join('; ')}.`,
  });

  // 2. Modalidad
  const modalityCriterion = evaluateModality(rawText, norm, headerNorm, modality);
  criteria.push(modalityCriterion);

  // 3. Motivo permitido
  const hasAllowedMotive = /(capacitacion|planificacion|aniversario)/.test(norm);
  const mentionsAutocuidado = /autocuidado/.test(norm);
  const autocuidadoJustified =
    !mentionsAutocuidado ||
    (/(clima laboral|bienestar)/.test(norm) &&
      /(calidad educativa|servicio educativo|gestion pedagogica|aprendizaje|mejora institucional|equipo)/.test(
        norm,
      ));
  const mentionsRecreationalOnly =
    /(paseo|fiesta|carrete|asado recreativo|dia de playa|spa|piscina recreativa)/.test(norm) &&
    !/(clima laboral|pedagogic|institucional)/.test(norm);

  const motivoOk = hasAllowedMotive && autocuidadoJustified && !mentionsRecreationalOnly;
  let motivoDetail =
    'El motivo se ajusta a lo permitido por el Manual VTF JUNJI (Capacitación, Planificación o Aniversario).';
  if (!hasAllowedMotive) {
    motivoDetail =
      'Debe indicar explícitamente un motivo permitido: Capacitación, Planificación o Aniversario.';
  } else if (mentionsRecreationalOnly) {
    motivoDetail =
      'Se mencionan actividades recreativas sin vincularlas a un fin técnico-pedagógico o de clima laboral institucional.';
  } else if (!autocuidadoJustified) {
    motivoDetail =
      'Al incluir Autocuidado, debe fundamentarse explícitamente como herramienta para mejorar el clima laboral y la calidad educativa.';
  } else if (mentionsAutocuidado) {
    motivoDetail =
      'Motivo permitido verificado: el componente de autocuidado está vinculado con el clima laboral y la calidad educativa.';
  }

  criteria.push({
    id: 'motivo_permitido',
    title: 'Motivo Permitido (Capacitación, Planificación o Aniversario)',
    required: true,
    status: motivoOk ? 'cumple' : 'no_cumple',
    detail: motivoDetail,
  });

  // 4. Fundamentación (sección real con extensión y sustento normativo)
  const fundSection = sliceSection(
    norm,
    /\b(?:\d+\.\s*)?(?:fundamentacion|justificacion)\b/,
    /\b(?:\d+\.\s*)?(?:objetivo general|objetivos?\s+pedagogic|objetivos?\s+institucional|objetivos?\s+especific|cronograma|programa de actividades)\b/,
  );
  const fundBodyLen = fundSection.replace(/^(?:\d+\.\s*)?(?:fundamentacion|justificacion)\s*[:\-]?\s*/, '').trim().length;
  const hasFundNorm = /(junji|manual|transferencia de fondos|vtf|normativa)/.test(fundSection);
  const hasFundPurpose =
    /(clima laboral|bienestar|mejora institucional|calidad|cohesion|socioemocional|desarrollo profesional|educacion parvularia)/.test(
      fundSection,
    );

  const fundIssues: string[] = [];
  if (!fundSection) {
    fundIssues.push('falta la sección "Fundamentación"');
  } else {
    if (fundBodyLen < 90) {
      fundIssues.push('el texto de Fundamentación es demasiado breve o incompleto (desarrolla el argumento en al menos 2 líneas)');
    }
    if (!hasFundNorm) {
      fundIssues.push('debe citar el marco normativo (JUNJI / Manual de Transferencia de Fondos VTF / normativa vigente)');
    }
    if (!hasFundPurpose) {
      fundIssues.push('debe explicar el propósito (clima laboral, bienestar, cohesión, mejora institucional o calidad educativa)');
    }
  }

  criteria.push({
    id: 'fundamentacion',
    title: 'Fundamentación',
    required: true,
    status: fundIssues.length === 0 ? 'cumple' : 'no_cumple',
    detail:
      fundIssues.length === 0
        ? `Fundamentación completa y fundamentada en normativa JUNJI/VTF (${fundBodyLen} caracteres analizados).`
        : `Falta corregir en Fundamentación: ${fundIssues.join('; ')}.`,
  });

  // 5. Objetivo General (sección real con verbo pedagógico/institucional y desarrollo)
  const objSection = sliceSection(
    norm,
    /\b(?:\d+\.\s*)?(?:objetivo general|objetivos?\s+pedagogic\w*|objetivos?\s+institucional\w*|proposito de la jornada)\b/,
    /\b(?:\d+\.\s*)?(?:objetivos?\s+especific|cronograma|programa de actividades|itinerario|vinculacion)\b/,
  );
  const objBody = objSection
    .replace(
      /^(?:\d+\.\s*)?(?:objetivo general|objetivos?\s+pedagogic\w*|objetivos?\s+institucional\w*|proposito de la jornada)\s*[:\-]?\s*/,
      '',
    )
    .trim();
  const hasActionVerb =
    /\b(promover|fortalecer|desarrollar|analizar|evaluar|capacitar|reflexionar|mejorar|potenciar|elaborar|construir|consolidar|implementar|acompanar|fomentar|generar|optimizar|planificar|disenar|instalar|resignificar|favorecer|garantizar|asegurar|actualizar|propiciar)\b/.test(
      objBody,
    );

  const objIssues: string[] = [];
  if (!objSection) {
    objIssues.push('falta la sección "Objetivo General"');
  } else {
    if (objBody.length < 40) {
      objIssues.push('el Objetivo General es muy corto o está vacío');
    }
    if (!hasActionVerb) {
      objIssues.push('redacta el objetivo comenzando con un verbo en infinitivo (ej.: Promover, Fortalecer, Analizar, Desarrollar)');
    }
  }

  criteria.push({
    id: 'objetivo_general',
    title: 'Objetivo General',
    required: true,
    status: objIssues.length === 0 ? 'cumple' : 'no_cumple',
    detail:
      objIssues.length === 0
        ? 'Objetivo General claro, redactado con verbo en infinitivo y coherente con la jornada.'
        : `Observaciones en Objetivo General: ${objIssues.join('; ')}.`,
  });

  // 6. Cronograma de Actividades (horarios continuos, sin lagunas, sin superposiciones, bloques específicos y responsables reales)
  const cronoSection = sliceSection(
    norm,
    /\b(?:\d+\.\s*)?(?:cronograma|programa de actividades|itinerario)\b/,
    /\b(?:\d+\.\s*)?(?:vinculacion\s+con\s+el\s+pei|vinculacion\s+pei|participantes\b|nomina\b|medios\s+de\s+verificacion|checklist\s+de\s+verificacion|firma\s+(?:de\s+la\s+)?directora)\b/,
  );

  const rawCronoRanges = cronoSection ? parseTimeRanges(cronoSection) : [];
  const cronoRanges = rawCronoRanges
    .filter((b) => !(rawCronoRanges.length > 1 && b.end - b.start >= 300))
    .sort((a, b) => a.start - b.start);

  const singleTimes = cronoSection ? parseSingleTimes(cronoSection) : [];
  const hasResponsableLabel = /(responsable|encargad[oa]|a cargo|relator|monitor)/.test(
    cronoSection,
  );
  const responsibleRoles =
    cronoSection.match(
      /\b(directora|educadora|encargad[oa]|convivencia|comite|bienestar|equipo|monitor[a]?|relator[a]?|secretaria|asistente|tecnico|psicolog[oa]|sostenedor|profesional|dupla|coordinador[a]?|todo el equipo)\b/g,
    ) || [];
  const hasActivityTerms =
    /(actividad|apertura|taller|plenario|cierre|evaluacion|descripcion|reflexion|pausa|almuerzo|registro|analisis|dinamica|exposicion|trabajo grupal|acuerdos|desayuno)/.test(
      cronoSection,
    );

  const missingCrono: string[] = [];
  const cronoIssues: string[] = [];

  if (!cronoSection) {
    missingCrono.push('título o sección "Cronograma de Actividades"');
  } else {
    if (!hasActivityTerms) missingCrono.push('descripción detallada de actividades');
    if (!hasResponsableLabel) {
      missingCrono.push('columna o mención de "Responsable"');
    } else if (responsibleRoles.length < 2) {
      cronoIssues.push(
        'Debes indicar explícitamente quién es responsable en cada bloque (ej.: Directora, Enc. Convivencia, Comité de Bienestar, Todo el equipo).',
      );
    }

    if (cronoRanges.length >= 2) {
      // Check minimum granularity
      const jornadaDurationMin = validJornadaRange
        ? validJornadaRange.end - validJornadaRange.start
        : cronoRanges[cronoRanges.length - 1].end - cronoRanges[0].start;
      const minExpectedBlocks = jornadaDurationMin > 270 ? 4 : 3;
      if (cronoRanges.length < minExpectedBlocks) {
        cronoIssues.push(
          `El cronograma tiene solo ${cronoRanges.length} bloques para una jornada extensa; desglosa las actividades en al menos ${minExpectedBlocks} bloques específicos.`,
        );
      }

      // Check inverted / too-long blocks
      for (const block of cronoRanges) {
        if (block.end <= block.start) {
          cronoIssues.push(
            `El bloque ${block.raw} tiene hora de término igual o anterior al inicio.`,
          );
        } else if (block.end - block.start > 150) {
          cronoIssues.push(
            `El bloque ${block.raw} dura ${formatDurationMinutes(block.end - block.start)}; divídelo en actividades más específicas.`,
          );
        }
      }

      // Check gaps & overlaps
      let currentEnd = cronoRanges[0].end;
      let prevRaw = cronoRanges[0].raw;
      for (let i = 1; i < cronoRanges.length; i += 1) {
        const next = cronoRanges[i];
        const gap = next.start - currentEnd;
        if (gap > 10) {
          cronoIssues.push(
            `Hay una laguna horaria sin actividad entre las ${formatMinutes(currentEnd)} y las ${formatMinutes(next.start)} (${formatDurationMinutes(gap)} sin detallar).`,
          );
        } else if (gap < -5) {
          cronoIssues.push(
            `Los bloques ${prevRaw} y ${next.raw} se superponen (${formatDurationMinutes(Math.abs(gap))}).`,
          );
        }
        if (next.end >= currentEnd) {
          currentEnd = next.end;
          prevRaw = next.raw;
        }
      }

      // Verify full coverage against declared Horario in Datos Generales
      if (validJornadaRange) {
        const firstStart = cronoRanges[0].start;
        if (firstStart - validJornadaRange.start > 10) {
          cronoIssues.push(
            `El cronograma comienza a las ${formatMinutes(firstStart)}, pero el horario general inicia a las ${formatMinutes(validJornadaRange.start)} (falta detallar ese tramo inicial).`,
          );
        }
        if (validJornadaRange.end - currentEnd > 10) {
          cronoIssues.push(
            `El cronograma termina a las ${formatMinutes(currentEnd)}, pero el horario general finaliza a las ${formatMinutes(validJornadaRange.end)} (falta detallar ese tramo final).`,
          );
        }
      }
    } else if (singleTimes.length >= 3) {
      let foundJump = false;
      for (let i = 1; i < singleTimes.length; i += 1) {
        const diff = singleTimes[i] - singleTimes[i - 1];
        if (diff >= 120) {
          foundJump = true;
          cronoIssues.push(
            `Se detectó un salto horario entre las ${formatMinutes(singleTimes[i - 1])} y las ${formatMinutes(singleTimes[i])} (${formatDurationMinutes(diff)}) sin especificar hora de inicio y término ni actividades intermedias.`,
          );
        }
      }
      if (!foundJump) {
        cronoIssues.push(
          'Especifica cada bloque con hora de inicio y término (ej.: 08:30 – 09:00, 09:00 – 10:30) para comprobar que no existan lagunas.',
        );
      }
    } else {
      missingCrono.push(
        'bloques horarios con inicio y término (ej.: 08:30 – 09:00, 09:00 – 10:30...)',
      );
    }
  }

  const cronoOk = missingCrono.length === 0 && cronoIssues.length === 0;
  const cronoDetailParts: string[] = [];
  if (missingCrono.length > 0) {
    cronoDetailParts.push(`Falta en el cronograma: ${missingCrono.join(', ')}.`);
  }
  if (cronoIssues.length > 0) {
    cronoDetailParts.push(cronoIssues.join(' '));
  }

  criteria.push({
    id: 'cronograma',
    title: 'Cronograma de Actividades (continuo, específico y con responsables)',
    required: true,
    status: cronoOk ? 'cumple' : 'no_cumple',
    detail: cronoOk
      ? `Cronograma continuo y detallado (${cronoRanges.length} bloques de ${formatMinutes(cronoRanges[0].start)} a ${formatMinutes(Math.max(...cronoRanges.map((b) => b.end)))}, sin lagunas ni superposiciones, con responsables asignados).`
      : cronoDetailParts.join(' '),
  });

  // 7. Vinculación con PEI / PME (sección real con Dimensión + Acción/Meta completadas)
  const peiSection = sliceSection(
    norm,
    /\b(?:\d+\.\s*)?(?:vinculacion\s+con\s+el\s+pei|vinculacion\s+pei|\bpei\s*\/\s*pme\b|\bpme\b)\b/,
    /\b(?:\d+\.\s*)?(?:participantes\b|nomina\b|medios\s+de\s+verificacion|checklist\s+de\s+verificacion|firma\s+(?:de\s+la\s+)?directora)\b/,
  );

  const peiIssues: string[] = [];
  if (!peiSection) {
    peiIssues.push('falta la sección "Vinculación con el PEI / PME"');
  } else {
    const hasDimensionNamed =
      /(gestion pedagogica|liderazgo|convivencia|gestion de recursos|dimension\s+(?:pme\s*)?[:\-]?\s*[a-z]{4,})/.test(
        peiSection,
      );
    const accionMatch = peiSection.match(
      /(?:accion\s*\/\s*meta|accion|meta|objetivo estrategico|desarrollo profesional|subdimension)[:\s\-]+([a-z0-9\s]{5,})/,
    );
    const hasAccionContent = Boolean(
      accionMatch &&
        !/^(participantes|checklist|medios|firma)/.test(accionMatch[1].trim()),
    );
    if (!hasDimensionNamed) {
      peiIssues.push(
        'indica claramente la Dimensión PME (ej.: Gestión Pedagógica, Liderazgo, Convivencia o Gestión de Recursos)',
      );
    }
    if (!hasAccionContent) {
      peiIssues.push(
        'detalla la Acción o Meta concreta del PEI/PME a la que tributa esta jornada',
      );
    }
  }

  criteria.push({
    id: 'vinculacion_pei_pme',
    title: 'Vinculación con el PEI / PME (Dimensión y Acción/Meta)',
    required: true,
    status: peiIssues.length === 0 ? 'cumple' : 'no_cumple',
    detail:
      peiIssues.length === 0
        ? 'Vinculación PEI/PME completa con Dimensión y Acción/Meta especificadas.'
        : `Falta completar en Vinculación PEI/PME: ${peiIssues.join('; ')}.`,
  });

  // 10. Firma Directora y Fecha de Entrega REAL (no líneas vacías ___ / ___ / 2026)
  const hasFirmaDirectora =
    /(firma\s*(?:de\s*la\s*)?directora|directora\s*firma|\bfirma\b.{0,20}\bdirectora\b)/.test(
      norm,
    );

  const firmaSectionStart = norm.search(
    /\b(?:fecha de entrega|firma\s*(?:de\s*la\s*)?directora)\b/,
  );
  const firmaSlice =
    firmaSectionStart !== -1
      ? norm.slice(Math.max(0, firmaSectionStart - 80), firmaSectionStart + 260)
      : '';
  const hasFechaEntregaLabel = /fecha de entrega/.test(norm);
  const fechaEntregaDates = extractDates(firmaSlice);
  const hasRealFechaEntrega = hasFechaEntregaLabel && fechaEntregaDates.length > 0;

  const missingFirma: string[] = [];
  if (!hasFirmaDirectora) missingFirma.push('espacio o mención de "Firma Directora"');
  if (!hasFechaEntregaLabel) {
    missingFirma.push('"Fecha de Entrega"');
  } else if (!hasRealFechaEntrega) {
    missingFirma.push('una fecha de entrega real completada (no dejar ___ / ___ / 2026 en blanco)');
  }

  criteria.push({
    id: 'firma_fecha',
    title: 'Firma Directora y Fecha de Entrega',
    required: true,
    status: missingFirma.length === 0 ? 'cumple' : 'no_cumple',
    detail:
      missingFirma.length === 0
        ? `Incluye espacio para Firma de la Directora y Fecha de Entrega (${fechaEntregaDates[0].raw}).`
        : `Falta completar: ${missingFirma.join(' y ')}.`,
  });

  // 11. Plazo de anticipación (OBLIGATORIO)
  const requiredBusinessDays = modality === 'A' ? 10 : 5;
  const businessDaysLeft = suspensionDate ? countBusinessDaysUntil(suspensionDate) : null;
  let plazoStatus: CriterionStatus = 'no_cumple';
  let plazoDetail = `No se pudo verificar la fecha de la suspensión para comprobar los ${requiredBusinessDays} días hábiles de anticipación exigidos en Modalidad ${modality}.`;

  if (businessDaysLeft !== null) {
    if (businessDaysLeft >= requiredBusinessDays) {
      plazoStatus = 'cumple';
      plazoDetail = `Cumple plazo: faltan aprox. ${businessDaysLeft} días hábiles hasta la fecha registrada (mínimo exigido: ${requiredBusinessDays} días hábiles para Modalidad ${modality}; cálculo referencial sin descontar feriados).`;
    } else if (businessDaysLeft >= 0) {
      plazoStatus = 'no_cumple';
      plazoDetail = `Fuera de plazo: faltan solo ${businessDaysLeft} ${businessDaysLeft === 1 ? 'día hábil' : 'días hábiles'} hasta la fecha registrada y la Modalidad ${modality} exige un mínimo de ${requiredBusinessDays} días hábiles de anticipación.`;
    } else {
      plazoStatus = 'no_cumple';
      plazoDetail = `Fuera de plazo: la fecha registrada ya pasó (${Math.abs(businessDaysLeft)} ${Math.abs(businessDaysLeft) === 1 ? 'día hábil' : 'días hábiles'} atrás), por lo que no cumple la anticipación mínima de ${requiredBusinessDays} días hábiles exigida para Modalidad ${modality}.`;
    }
  }
  criteria.push({
    id: 'plazo_anticipacion',
    title: `Plazo de Anticipación (mín. ${requiredBusinessDays} días hábiles)`,
    required: true,
    status: plazoStatus,
    detail: plazoDetail,
  });

  // Informaciones adicionales al final de todos los criterios Cumple / No cumple
  criteria.push({
    id: 'participantes',
    title: 'Lista de Participantes (se adjunta como evidencia)',
    required: false,
    status: 'informativo',
    detail:
      'La nómina de participantes (Nombre, RUT, Cargo y Firma) no se exige dentro de la planificación ni incide en su aprobación: debes subirla posteriormente en el apartado de Evidencia.',
  });

  // 12. Disposición común: Buen Trato y Evidencias (informativo)
  criteria.push({
    id: 'buen_trato_anual',
    title: 'Disposición Común: Buen Trato y Evidencias',
    required: false,
    status: 'informativo',
    detail:
      modality === 'A'
        ? 'Recuerda que al menos 1 de los 7 días anuales debe destinarse a Buen Trato y Protección Infantil, contar con el Acto Administrativo del sostenedor para cobertura del seguro laboral (Ley 16.744), dejar cartel de aviso visible en la puerta y enviar informe de evaluación en un plazo máximo de 48 horas.'
        : 'Recuerda que al menos 1 de los 7 días anuales debe destinarse a Buen Trato y Protección Infantil, mantener la carpeta de evidencias para supervisión y verificar que el cartel de aviso a las familias esté visible en la puerta principal.',
  });

  const requiredCriteria = criteria.filter((c) => c.required);
  const passedCount = requiredCriteria.filter((c) => c.status === 'cumple').length;
  const approved = passedCount === requiredCriteria.length;

  const modalityDetected =
    modalityCriterion.status === 'cumple' ? `Modalidad ${modality}` : 'Por verificar';

  const summary = approved
    ? `La planificación aprobó de forma minuciosa los ${requiredCriteria.length} criterios obligatorios de las orientaciones oficiales. Ya puedes subirla.`
    : `Cumple ${passedCount} de ${requiredCriteria.length} criterios obligatorios. Revisa cada observación marcada como "No cumple", corrige el documento y vuelve a subirlo.`;

  return { approved, modalityDetected, summary, criteria };
}

async function run() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.post('/api/send-notification-email', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      if (!authHeader.startsWith('Bearer ')) {
        res.status(401).json({ error: 'No autorizado.' });
        return;
      }
      const idToken = authHeader.slice('Bearer '.length).trim();
      if (!idToken || !firebaseAdminApp) {
        res.status(503).json({ error: 'Servicio de autenticación no disponible.' });
        return;
      }

      let decoded;
      try {
        decoded = await getAdminAuth(firebaseAdminApp).verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: 'Sesión inválida o expirada.' });
        return;
      }

      const actorEmail = (decoded.email || '').trim().toLowerCase();
      if (
        !decoded.email_verified ||
        !actorEmail.endsWith(`@${INSTITUTIONAL_EMAIL_DOMAIN}`)
      ) {
        res.status(403).json({ error: 'Se requiere un correo institucional verificado.' });
        return;
      }

      const body = (req.body || {}) as {
        eventType?: unknown;
        gardenName?: unknown;
        recordDate?: unknown;
        fileName?: unknown;
        displayName?: unknown;
      };

      const eventType: NotificationEventType | null =
        body.eventType === 'access_request' ||
        body.eventType === 'planning_upload' ||
        body.eventType === 'evidence_upload'
          ? body.eventType
          : null;
      const gardenName =
        typeof body.gardenName === 'string' ? body.gardenName.trim().slice(0, 140) : '';
      const rawRecordDate =
        typeof body.recordDate === 'string' ? body.recordDate.trim().slice(0, 10) : '';
      const recordDate = /^\d{4}-\d{2}-\d{2}$/.test(rawRecordDate) ? rawRecordDate : '';
      const fileName =
        typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 240) : '';
      const displayName =
        typeof body.displayName === 'string'
          ? body.displayName.trim().slice(0, 120)
          : typeof decoded.name === 'string'
            ? decoded.name.trim().slice(0, 120)
            : '';

      if (!eventType || !gardenName) {
        res.status(400).json({ error: 'Faltan datos obligatorios para enviar el aviso.' });
        return;
      }

      if (
        (eventType === 'planning_upload' || eventType === 'evidence_upload') &&
        !fileName
      ) {
        res.status(400).json({ error: 'Falta el nombre del documento.' });
        return;
      }

      const dedupeKey = `${decoded.uid}|${eventType}|${gardenName}|${recordDate}|${fileName}`;
      const gate = checkEmailRateAndDedupe(decoded.uid, dedupeKey);
      if (gate === 'deduped') {
        res.status(200).json({ sent: false, reason: 'deduped' });
        return;
      }
      if (gate === 'rate_limited') {
        res.status(429).json({ error: 'Demasiados avisos enviados recientemente.' });
        return;
      }

      const email = buildNotificationEmailContent({
        eventType,
        actorEmail,
        actorName: displayName,
        gardenName,
        recordDate,
        fileName,
      });

      const outcome = await deliverNotificationEmail(email);
      res.status(200).json(outcome);
    } catch {
      res.status(500).json({ error: 'No se pudo procesar el envío de correo.' });
    }
  });

  app.post('/api/review-planning', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        fileName?: unknown;
        mimeType?: unknown;
        dataBase64?: unknown;
        modality?: unknown;
        gardenName?: unknown;
        suspensionDate?: unknown;
      };

      const fileName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const providedMime = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const rawBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
      const modality: Modality | null =
        body.modality === 'A' ? 'A' : body.modality === 'B' ? 'B' : null;
      const gardenName =
        typeof body.gardenName === 'string' ? body.gardenName.trim().slice(0, 140) : '';
      const suspensionDate =
        typeof body.suspensionDate === 'string' ? body.suspensionDate.trim().slice(0, 10) : '';

      if (!fileName || !rawBase64 || !modality) {
        res.status(400).json({
          error: 'Faltan datos obligatorios para revisar la planificación (archivo y modalidad).',
        });
        return;
      }

      const cleanBase64 = extractBase64Payload(rawBase64);
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'El archivo seleccionado está vacío o no pudo leerse.' });
        return;
      }
      if (buffer.length > MAX_FILE_BYTES) {
        res.status(413).json({
          error: 'El archivo supera el tamaño máximo permitido de 10 MB para la revisión automática.',
        });
        return;
      }

      const mimeType = detectMimeType(fileName, providedMime);
      if (mimeType === 'application/msword') {
        res.status(400).json({
          error:
            'El formato antiguo (.doc) no permite lectura automática. Guarda el documento como PDF o Word (.docx) e intenta nuevamente.',
        });
        return;
      }
      if (mimeType === 'image/*') {
        res.status(400).json({
          error:
            'Para revisar automáticamente el contenido se necesita un archivo PDF o Word (.docx) con texto seleccionable. Exporta tu planificación como PDF o .docx e intenta nuevamente.',
        });
        return;
      }

      let extractedText = '';
      if (mimeType === 'application/pdf') {
        extractedText = await extractPdfText(buffer);
      } else if (
        mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        const result = await mammoth.extractRawText({ buffer });
        extractedText = (result.value || '').trim();
      } else {
        res.status(400).json({
          error:
            'Formato de archivo no compatible. Sube tu planificación en formato PDF o Word (.docx) con texto seleccionable.',
        });
        return;
      }

      if (extractedText.length < 30) {
        res.status(400).json({
          error:
            'No se pudo leer texto del archivo (puede estar escaneado como imagen). Exporta tu planificación directamente desde Word o Google Docs como PDF o .docx e intenta nuevamente.',
        });
        return;
      }

      const evaluation = evaluatePlanningDocument(
        extractedText,
        modality,
        gardenName,
        suspensionDate,
      );

      res.status(200).json({
        ...evaluation,
        modality,
        reviewedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[review-planning error]', err);
      res.status(500).json({
        error:
          'No se pudo leer el contenido del archivo. Asegúrate de que no esté dañado ni protegido con contraseña e intenta nuevamente.',
      });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

run().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
