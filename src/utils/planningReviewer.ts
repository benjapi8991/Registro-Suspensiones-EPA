import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import type {
  PlanningCriterionStatus,
  PlanningModality,
  PlanningReviewCriterion,
  PlanningReviewResult,
} from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const MAX_REVIEW_BYTES = 15 * 1024 * 1024; // 15 MB client-side limit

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
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '')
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
    /\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:hrs?\.?|horas?|h\.?)?\s*(?:-|–|—|a\s+las|a|hasta)\s*([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:hrs?\.?|horas?|h\.?)?\b/gi;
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

  const textRe =
    /\b(\d{1,2})\s+(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s+(?:de|del)?\s*(\d{4}))?\b/g;
  let m: RegExpExecArray | null;
  while ((m = textRe.exec(norm)) !== null) {
    results.push({
      day: Number(m[1]),
      month: SPANISH_MONTHS[m[2]],
      year: m[3] ? Number(m[3]) : null,
      raw: m[0],
    });
  }

  const dmyRe = /\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\b/g;
  while ((m = dmyRe.exec(norm)) !== null) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      results.push({ day, month, year, raw: m[0] });
    }
  }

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
  if (
    /\[(?:nombre|dia|mes|ano|año|fecha|lugar|direccion|recinto|horario|completar|indicar|escribir|xxx|inserte|agregar)[^\]]{0,35}\]/i.test(
      text,
    )
  ) {
    return true;
  }
  // Ignore standalone decorative horizontal divider lines (15+ underscores)
  const lines = text.split(/\r?\n/);
  return lines.some((line) => {
    const trimmed = line.trim();
    if (/^_{15,}$/.test(trimmed)) return false;
    return /_{5,}/.test(trimmed);
  });
}

function extractGardenTokens(gardenName: string): string[] {
  const norm = normalizeText(gardenName);
  return norm
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !GARDEN_STOPWORDS.has(tok));
}

export function countBusinessDaysUntil(targetDateStr: string): number | null {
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

function detectFileKind(file: File): 'pdf' | 'docx' | 'doc' | 'image' | 'other' {
  const mime = (file.type || '').trim().toLowerCase();
  const lower = (file.name || '').trim().toLowerCase();

  if (mime === 'application/pdf' || lower.endsWith('.pdf')) return 'pdf';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    lower.endsWith('.docx')
  ) {
    return 'docx';
  }
  if (mime === 'application/msword' || lower.endsWith('.doc')) return 'doc';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) {
    return 'image';
  }
  return 'other';
}

interface PdfTextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
}

function reconstructVisualPageText(runs: PdfTextRun[]): string {
  if (runs.length === 0) return '';

  // Sort visually top-to-bottom (y ascending in viewport coords), then left-to-right (x ascending)
  const sorted = [...runs].sort((a, b) => a.y - b.y || a.x - b.x);

  const lines: Array<{ y: number; fontSize: number; runs: PdfTextRun[] }> = [];
  for (const run of sorted) {
    const lastLine = lines[lines.length - 1];
    const lineTol = lastLine
      ? Math.max(Math.max(run.fontSize, lastLine.fontSize) * 0.48, 3)
      : 0;
    if (lastLine && Math.abs(run.y - lastLine.y) <= lineTol) {
      lastLine.runs.push(run);
      // Keep running average baseline so slightly shifted glyphs stay on the same line
      const n = lastLine.runs.length;
      lastLine.y = (lastLine.y * (n - 1) + run.y) / n;
      lastLine.fontSize = Math.max(lastLine.fontSize, run.fontSize);
    } else {
      lines.push({ y: run.y, fontSize: run.fontSize, runs: [run] });
    }
  }

  const outputLines: string[] = [];
  for (const line of lines) {
    line.runs.sort((a, b) => a.x - b.x);
    let lineText = '';
    let prevXEnd: number | null = null;
    let prevFontSize = line.fontSize;
    let prevEndedWithSpace = true;

    for (const run of line.runs) {
      const text = run.str;
      if (!text) continue;

      if (prevXEnd !== null && !prevEndedWithSpace && !/^\s/.test(text)) {
        const gap = run.x - prevXEnd;
        const refSize = Math.min(run.fontSize, prevFontSize);
        const spaceThreshold = Math.max(refSize * 0.14, 1.1);
        const prevChar = lineText.slice(-1);
        const isBoundaryAfterPunct = /[:;.,)\]]/.test(prevChar) && gap > 0.4;
        if (gap > spaceThreshold || isBoundaryAfterPunct) {
          lineText += ' ';
        }
      }

      lineText += text;
      prevXEnd = Math.max(prevXEnd ?? 0, run.x + run.width);
      prevFontSize = run.fontSize;
      prevEndedWithSpace = /\s$/.test(text);
    }

    const trimmed = lineText.replace(/[ \t]+/g, ' ').trim();
    if (trimmed) outputLines.push(trimmed);
  }

  return outputLines.join('\n');
}

async function extractPdfTextInBrowser(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
    disableFontFace: true,
  });

  try {
    const doc = await loadingTask.promise;
    const chunks: string[] = [];
    for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const runs: PdfTextRun[] = [];

      for (const rawItem of content.items) {
        if (!('str' in rawItem)) continue;
        const text = rawItem.str;
        if (!text) continue;

        const rawTransform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0];
        const tx = pdfjsLib.Util.transform(viewport.transform, rawTransform);
        const x = typeof tx[4] === 'number' ? tx[4] : 0;
        const y = typeof tx[5] === 'number' ? tx[5] : 0;
        const fontSize = Math.max(
          Math.hypot(tx[0] || 0, tx[1] || 0),
          Math.hypot(tx[2] || 0, tx[3] || 0),
          typeof rawItem.height === 'number' ? Math.abs(rawItem.height) : 0,
          6,
        );
        const rawWidth = typeof rawItem.width === 'number' ? Math.max(0, rawItem.width) : 0;
        const width = rawWidth > 0 ? rawWidth * (viewport.scale || 1) : 0;

        runs.push({ str: text, x, y, width, fontSize });
      }

      const pageText = reconstructVisualPageText(runs);
      if (pageText) chunks.push(pageText);
    }
    return chunks.join('\n\n').trim();
  } finally {
    await loadingTask.destroy();
  }
}

async function extractDocxTextInBrowser(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return (result.value || '').trim();
}

function evaluateModality(
  rawText: string,
  norm: string,
  headerSlice: string,
  declared: PlanningModality,
): PlanningReviewCriterion {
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
    /(?:[☑☒✓✔✗✘]|\[\s*x\s*\]|\(\s*x\s*\))\s*fuera del establecimiento/i.test(rawHeader) ||
    /(?:[☑☒✓✔✗✘]|\[\s*x\s*\]|\(\s*x\s*\))\s*fuera del jard[ií]n/i.test(rawHeader) ||
    /modalidad\s*[:\-–—]?\s*(?:modalidad\s*a\b|a\b(?:\s*[:\-–—]|\s+fuera|\s*$|\s*\n)|fuera del establecimiento|fuera del jard[ií]n)/im.test(
      rawHeader,
    );
  const insideChecked =
    /(?:[☑☒✓✔✗✘]|\[\s*x\s*\]|\(\s*x\s*\))\s*dentro del establecimiento/i.test(rawHeader) ||
    /(?:[☑☒✓✔✗✘]|\[\s*x\s*\]|\(\s*x\s*\))\s*dentro del jard[ií]n/i.test(rawHeader) ||
    /modalidad\s*[:\-–—]?\s*(?:modalidad\s*b\b|b\b(?:\s*[:\-–—]|\s+dentro|\s*$|\s*\n)|dentro del establecimiento|dentro del jard[ií]n)/im.test(
      rawHeader,
    );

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

const NON_VERB_AR_ER_IR = new Set([
  'lugar',
  'lugares',
  'hogar',
  'familiar',
  'escolar',
  'preescolar',
  'parvular',
  'curricular',
  'extracurricular',
  'particular',
  'regular',
  'irregular',
  'similar',
  'singular',
  'popular',
  'estandar',
  'pilar',
  'ejemplar',
  'auxiliar',
  'titular',
  'circular',
  'celular',
  'solar',
  'polar',
  'molar',
  'nuclear',
  'preliminar',
  'secular',
  'triangular',
  'rectangular',
  'tabular',
  'linear',
  'militar',
  'colar',
  'collar',
  'bazar',
  'altar',
  'paladar',
  'radar',
  'pulgar',
  'bienestar',
  'malestar',
  'taller',
  'mujer',
  'ayer',
  'primer',
  'tercer',
  'cualquier',
  'lider',
  'caracter',
  'escaner',
  'dossier',
  'master',
  'poster',
  'super',
  'inter',
  'hiper',
  'porvenir',
  'martir',
  'elixir',
]);

const PEDAGOGICAL_INFINITIVE_RE =
  /\b(?:(?:auto|co|re)?evaluar|promover|fortalecer|desarrollar|analizar|capacitar|reflexionar|mejorar|potenciar|elaborar|construir|consolidar|implementar|acompanar|fomentar|generar|optimizar|planificar|disenar|instalar|resignificar|favorecer|garantizar|asegurar|actualizar|propiciar|revisar|valorar|diagnosticar|identificar|reconocer|comprender|profundizar|socializar|coordinar|organizar|articular|visualizar|sistematizar|verificar|monitorear|orientar|apoyar|guiar|motivar|sensibilizar|concientizar|concienciar|impulsar|contribuir|facilitar|establecer|definir|crear|proponer|ejecutar|aplicar|realizar|participar|compartir|intercambiar|integrar|incorporar|adoptar|reafirmar|reforzar|renovar|avanzar|proyectar|retroalimentar|cuidar|resguardar|proteger|prevenir|atender|abordar|explorar|indagar|observar|registrar|documentar|informar|comunicar|difundir|expresar|celebrar|conmemorar|enriquecer|transformar|innovar|adaptar|ajustar|unificar|consensuar|acordar|validar|contrastar|comparar|diferenciar|priorizar|seleccionar|estructurar|determinar|conocer|entender|aprender|crecer|responder|resolver|mantener|sostener|ejercer|descubrir|constituir|incluir|concluir|reunir|intervenir|adquirir|transmitir|asumir|dirigir|corregir|conducir|producir|reducir|lograr|brindar|ofrecer|otorgar|alcanzar|cumplir|ejercitar|practicar|experimentar|vivenciar|contextualizar|problematizar|gestionar|liderar|cohesionar|distender|revitalizar|estimular|generar|reflexionar|evidenciar)(?:se|nos|la|lo|las|los|le|les)?\b/;

function normalizeTextKeepLines(input: string): string {
  return input
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t\f\v]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function hasInfinitiveVerb(objBody: string): boolean {
  const cleaned = objBody.replace(/^[\s•·▪◦\-–—*:.,;/()[\]"'“”«»\d]+/, '').trim();
  if (!cleaned) return false;
  if (PEDAGOGICAL_INFINITIVE_RE.test(cleaned)) return true;

  // Fallback: check the opening words for any Spanish infinitive ending in -ar/-er/-ir
  const tokens = cleaned
    .split(/[^a-z]+/)
    .filter((t) => t.length >= 4)
    .slice(0, 6);

  for (const tok of tokens) {
    if (NON_VERB_AR_ER_IR.has(tok)) continue;
    if (/^[a-z]{4,}(?:ar|er|ir)(?:se|nos|la|lo|las|los|le|les)?$/.test(tok)) {
      return true;
    }
  }
  return false;
}

interface SectionCandidateResult {
  found: boolean;
  heading: string;
  body: string;
  startIdx: number;
  endIdx: number;
}

const PRECEDING_NON_HEADING_RE =
  /\b(?:el|la|los|las|del|al|un|una|su|sus|este|esta|ese|esa|nuestro|nuestra|como|cuyo|por|para|con|sobre|hacia|segun|mediante|en)\s*$/;

function extractSectionByHeading(
  lineNorm: string,
  startPattern: RegExp,
  endPattern: RegExp,
  options?: {
    minGoodLen?: number;
    requireHeading?: boolean;
    excludeRanges?: Array<[number, number]>;
    stripHeadingSuffixRe?: RegExp;
    bonusScore?: (body: string) => number;
  },
): SectionCandidateResult {
  const minGoodLen = options?.minGoodLen ?? 40;
  const requireHeading = options?.requireHeading ?? true;
  const excludeRanges = options?.excludeRanges ?? [];
  const candidates: Array<{
    heading: string;
    body: string;
    startIdx: number;
    endIdx: number;
    score: number;
  }> = [];
  const globalStart = new RegExp(
    startPattern.source,
    startPattern.flags.includes('g') ? startPattern.flags : `${startPattern.flags}g`,
  );

  for (const match of lineNorm.matchAll(globalStart)) {
    const idx = match.index ?? 0;
    if (excludeRanges.some(([s, e]) => idx >= s && idx < e)) continue;

    const matchedText = match[0];
    const before = lineNorm.slice(Math.max(0, idx - 28), idx);
    const afterStart = idx + matchedText.length;
    const fromAfter = lineNorm.slice(afterStart);

    const isLineStart = before.length === 0 || before.endsWith('\n');
    const isNumbered = /^(?:\d|[ivxlcdm]+\.)/.test(matchedText);
    const hasHeadingPunct = /^[\s]*[:\n\-–—]/.test(fromAfter);
    const looksMidSentence = !isLineStart && !isNumbered && PRECEDING_NON_HEADING_RE.test(before);
    const looksLikeTablePipeCell =
      !isLineStart && !isNumbered && /[|]\s*$/.test(before) && /^\s*[|]/.test(fromAfter);

    if (requireHeading) {
      if (looksMidSentence || looksLikeTablePipeCell) continue;
      if (!isLineStart && !isNumbered && !hasHeadingPunct) continue;
      // Avoid matching words buried inside a long line of prose without numbering or line start
      if (!isLineStart && !isNumbered) {
        const lineStartIdx = lineNorm.lastIndexOf('\n', idx - 1) + 1;
        const prefixOnLine = lineNorm.slice(lineStartIdx, idx).trim();
        if (prefixOnLine.length > 18) continue;
      }
    }

    const endRel = fromAfter.search(endPattern);
    const endIdx = endRel !== -1 ? afterStart + endRel : lineNorm.length;
    const rawBody = (endRel !== -1 ? fromAfter.slice(0, endRel) : fromAfter).trim();
    let cleanedBody = rawBody
      .replace(/^[\s:/\-–—•·|]+/, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (options?.stripHeadingSuffixRe) {
      cleanedBody = cleanedBody.replace(options.stripHeadingSuffixRe, '').trim();
    }

    let score = 0;
    if (isLineStart) score += 5;
    if (isNumbered) score += 3;
    if (hasHeadingPunct) score += 2;
    if (looksMidSentence) score -= 6;
    if (cleanedBody.length >= minGoodLen) score += 3;
    else if (cleanedBody.length >= 15) score += 1;
    if (options?.bonusScore) score += options.bonusScore(cleanedBody);

    candidates.push({ heading: matchedText, body: cleanedBody, startIdx: idx, endIdx, score });
  }

  if (candidates.length === 0) {
    return { found: false, heading: '', body: '', startIdx: -1, endIdx: -1 };
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  return {
    found: true,
    heading: best.heading,
    body: best.body,
    startIdx: best.startIdx,
    endIdx: best.endIdx,
  };
}

function extractObjetivoGeneralBody(rawText: string): { found: boolean; body: string } {
  const lineNorm = normalizeTextKeepLines(rawText);
  const startPattern =
    /(?:\b(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)\s*)?(?:objetivos?\s+general(?:es)?|objetivos?\s+pedagogic\w*|objetivos?\s+institucional\w*|proposito\s+de\s+la\s+jornada)\b/g;
  const endPattern =
    /(?:(?:^|\n)\s*(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)?\s*(?:objetivos?\s+especific\w*|cronograma(?:\s+de\s+actividades)?|programa\s+de\s+actividades|itinerario|vinculacion\s+(?:con\s+el\s+pei|pei|pme)|articulacion\s+(?:con\s+el\s+pei|pei|pme)|desarrollo\s+de\s+actividades|plan\s+de\s+actividades|metodologia|participantes|nomina|recursos|medios\s+de\s+verificacion|checklist(?:\s+de\s+verificacion)?|evaluacion\s+de\s+la\s+jornada|resultados\s+esperados|firma\s+(?:de\s+la\s+)?directora)\b|(?:^|\n)\s*(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)\s*vinculacion\b|\b(?:\d+(?:\.\d+)*\.?\s*)?(?:objetivos?\s+especific\w*|cronograma\s+de\s+actividades|programa\s+de\s+actividades|itinerario|vinculacion\s+con\s+el\s+pei|vinculacion\s+pei|vinculacion\s+pme|medios\s+de\s+verificacion|checklist\s+de\s+verificacion|firma\s+(?:de\s+la\s+)?directora)\b)/;

  const parsed = extractSectionByHeading(lineNorm, startPattern, endPattern, {
    minGoodLen: 40,
    requireHeading: true,
    bonusScore: (body) => (hasInfinitiveVerb(body) ? 4 : 0),
  });
  return { found: parsed.found, body: parsed.body };
}

export function evaluatePlanningText(
  rawText: string,
  modality: PlanningModality,
  gardenName = '',
  suspensionDate = '',
): PlanningReviewResult {
  const norm = normalizeText(rawText);
  const lineNorm = normalizeTextKeepLines(rawText);
  const criteria: PlanningReviewCriterion[] = [];

  const headerLineEnd = lineNorm.search(
    /(?:^|\n)\s*(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)?\s*(?:fundamentacion|justificacion|presentacion|antecedentes|objetivos?\s+general(?:es)?|cronograma(?:\s+de\s+actividades)?)\b/,
  );
  const headerNorm =
    headerLineEnd > 60
      ? lineNorm.slice(0, headerLineEnd).replace(/\s+/g, ' ').trim()
      : (() => {
          const fallbackIdx = norm.search(
            /\b(?:\d+\.\s*)?(?:fundamentacion|justificacion|antecedentes|objetivo general|cronograma)\b/,
          );
          return fallbackIdx > 60 ? norm.slice(0, fallbackIdx) : norm.slice(0, 1500);
        })();
  const headerRaw = rawText.slice(0, Math.min(rawText.length, headerNorm.length + 250));

  // 1. Datos Generales del Establecimiento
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

  const hasFechaLabel = /fecha/.test(headerNorm);
  const headerDates = extractDates(headerNorm);
  let effectiveDateForLeadTime = suspensionDate;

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
  } else if (headerDates[0]?.year) {
    const d0 = headerDates[0];
    effectiveDateForLeadTime = `${d0.year}-${String(d0.month).padStart(2, '0')}-${String(d0.day).padStart(2, '0')}`;
  }

  const hasLugarField = /(?:lugar|recinto|direccion|salon|hotel|dependencias|sede)/.test(
    headerNorm,
  );
  const lugarSnippetMatch = headerNorm.match(
    /(?:lugar|recinto|direccion)[:\s\-]+(.{0,140})/,
  );
  const lugarSnippet = (lugarSnippetMatch?.[1] || '')
    .split(/\s+(?:horario|fecha|establecimiento|modalidad|hora)\b|[\n;]/)[0]
    .replace(/^[_\s\-:]+|[_\s\-:]+$/g, '')
    .trim();
  const lugarIsEmptyOrVague =
    /(por confirmar|por definir|pendiente|a confirmar)/.test(lugarSnippet) ||
    (Boolean(lugarSnippetMatch) && lugarSnippet.length < 5);

  if (!hasLugarField || lugarIsEmptyOrVague) {
    datosIssues.push(
      modality === 'A'
        ? 'dirección o recinto exacto fuera del establecimiento'
        : 'lugar específico de realización',
    );
  } else if (modality === 'A') {
    const hasExternalSpecifics =
      /(calle|av\.?|avenida|pasaje|camino|parcela|km|n°|#|hotel|centro|salon|complejo|cabana|casa|hosteria|sede|recinto|quinta|restaurante?|cafe|club|estadio|parque|plaza|gimnasio|biblioteca|auditorio|teatro|museo|universidad|instituto|colegio|escuela|fundacion|corporacion|municipalidad|iglesia|parroquia|junta|campamento|camping|resort|hostal|lodge|termas|vina|fundo|estancia|explanada|pabellon|sector|localidad|comuna|ruta|villa|poblacion|\d{2,})/.test(
        headerNorm,
      );
    if (!hasExternalSpecifics) {
      datosIssues.push(
        'en Modalidad A debes especificar el nombre del recinto y/o dirección exacta (calle, avenida, número, km o nombre del lugar)',
      );
    }
  }

  const headerRanges = parseTimeRanges(headerNorm);
  const validJornadaRange = headerRanges.find((r) => r.end > r.start && r.end - r.start >= 180);
  const hasHorarioLabel =
    /(?:horario|hora\s+de\s+inicio|jornada\s*[:\-]|de\s+\d{1,2}[:.]\d{2})/.test(headerNorm);
  if (!validJornadaRange || (!hasHorarioLabel && headerRanges.length === 0)) {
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
        ? `Datos completos${gardenName ? ` (${gardenName})` : ''}, horario ${formatMinutes(validJornadaRange!.start)}–${formatMinutes(validJornadaRange!.end)}.`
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
    (/(clima laboral|bienestar|salud mental|cohesion|convivencia)/.test(norm) &&
      /(calidad educativa|servicio educativo|calidad de la atencion|gestion pedagogica|practicas pedagogicas|educacion parvularia|aprendizaje|mejora institucional|equipo)/.test(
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

  let missingSectionCount = 0;

  // 4. Fundamentación
  const fundStartRe =
    /(?:\b(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)\s*)?(?:fundamentacion|fundamento|justificacion)\b/g;
  const fundEndRe =
    /(?:(?:^|\n)\s*(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)?\s*(?:objetivos?\s+general(?:es)?|objetivos?\s+pedagogic\w*|objetivos?\s+institucional\w*|objetivos?\s+especific\w*|proposito\s+de\s+la\s+jornada|cronograma(?:\s+de\s+actividades)?|programa\s+de\s+actividades|itinerario|vinculacion\s+(?:con\s+el\s+pei|pei|pme)|articulacion\s+(?:con\s+el\s+pei|pei|pme)|participantes|nomina|medios\s+de\s+verificacion|checklist|firma\s+(?:de\s+la\s+)?directora)\b|\b(?:\d+(?:\.\d+)*\.?\s*)(?:objetivos?\s+general(?:es)?|objetivos?\s+pedagogic\w*|objetivos?\s+institucional\w*|objetivos?\s+especific\w*|cronograma|programa\s+de\s+actividades)\b)/;
  const fundNormRe = /(junji|manual|transferencia de fondos|vtf|normativa|ordinario|oficio|resolucion|decreto|ley\s*16\.?744|slep)/;
  const fundPurposeRe =
    /(clima laboral|bienestar|mejora institucional|calidad|cohesion|socioemocional|desarrollo profesional|educacion parvularia|aprendizaje|convivencia|trabajo colaborativo|practicas pedagogicas|comunidad educativa)/;

  const fundParsed = extractSectionByHeading(lineNorm, fundStartRe, fundEndRe, {
    minGoodLen: 90,
    requireHeading: true,
    stripHeadingSuffixRe: /^(?:tecnic[ao]|pedagogic[ao]|institucional|de la jornada)\s*[:\-]?\s*/,
    bonusScore: (body) =>
      (fundNormRe.test(body) ? 3 : 0) + (fundPurposeRe.test(body) ? 3 : 0),
  });
  const fundBody = fundParsed.body;
  const fundBodyLen = fundBody.length;
  const hasFundNorm = fundNormRe.test(fundBody);
  const hasFundPurpose = fundPurposeRe.test(fundBody);

  const fundIssues: string[] = [];
  if (!fundParsed.found) {
    missingSectionCount += 1;
    fundIssues.push(
      'no se encontró ningún apartado titulado «Fundamentación» (requerido según las Orientaciones oficiales, Anexo 1 y Anexo 2). Agrega la sección con su título e incluye el marco normativo JUNJI/VTF y el propósito de la jornada',
    );
  } else {
    if (fundBodyLen < 90) {
      const preview = fundBody ? ` — "${fundBody.slice(0, 80)}${fundBody.length > 80 ? '...' : ''}"` : '';
      fundIssues.push(
        `el texto de Fundamentación es demasiado breve o incompleto (${fundBodyLen} caracteres analizados${preview}; desarrolla el argumento en al menos 2 líneas)`,
      );
    }
    if (!hasFundNorm) {
      fundIssues.push(
        'debe citar el marco normativo (JUNJI / Manual de Transferencia de Fondos VTF / normativa vigente)',
      );
    }
    if (!hasFundPurpose) {
      fundIssues.push(
        'debe explicar el propósito (clima laboral, bienestar, cohesión, mejora institucional o calidad educativa)',
      );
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
        : !fundParsed.found
          ? `Falta el apartado obligatorio: ${fundIssues[0]}.`
          : `Falta corregir en Fundamentación: ${fundIssues.join('; ')}.`,
  });

  // 5. Objetivo General
  const objParsed = extractObjetivoGeneralBody(rawText);
  const objBody = objParsed.body;
  const hasActionVerb = hasInfinitiveVerb(objBody);

  const objIssues: string[] = [];
  if (!objParsed.found) {
    missingSectionCount += 1;
    objIssues.push(
      'no se encontró ningún apartado titulado «Objetivo General» (requerido según las Orientaciones oficiales, Anexo 1 y Anexo 2). Agrega la sección con su título y redacta el objetivo comenzando con un verbo en infinitivo (ej.: Promover, Fortalecer, Analizar, Evaluar, Desarrollar)',
    );
  } else {
    const preview = objBody
      ? ` (texto analizado: "${objBody.slice(0, 80)}${objBody.length > 80 ? '...' : ''}")`
      : ' (no se detectó texto bajo el título)';
    if (objBody.length < 40) {
      objIssues.push(`el Objetivo General es muy corto o está vacío (${objBody.length} caracteres${preview})`);
    }
    if (!hasActionVerb) {
      objIssues.push(
        `redacta el objetivo comenzando con un verbo en infinitivo (ej.: Promover, Fortalecer, Analizar, Evaluar, Desarrollar)${objBody.length >= 40 ? preview : ''}`,
      );
    }
  }

  criteria.push({
    id: 'objetivo_general',
    title: 'Objetivo General',
    required: true,
    status: objIssues.length === 0 ? 'cumple' : 'no_cumple',
    detail:
      objIssues.length === 0
        ? `Objetivo General claro, redactado con verbo en infinitivo y coherente con la jornada (${objBody.length} caracteres analizados).`
        : !objParsed.found
          ? `Falta el apartado obligatorio: ${objIssues[0]}.`
          : `Observaciones en Objetivo General: ${objIssues.join('; ')}.`,
  });

  // 6. Cronograma de Actividades
  const cronoParsed = extractSectionByHeading(
    lineNorm,
    /(?:\b(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)\s*)?(?:cronograma(?:\s+de\s+actividades)?|programa\s+de\s+actividades|itinerario)\b/g,
    /(?:(?:^|\n)\s*(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)?\s*(?:vinculacion\s+(?:con\s+el\s+)?(?:pei|pme)|articulacion\s+(?:con\s+el\s+)?(?:pei|pme)|alineamiento\s+(?:con\s+el\s+)?(?:pei|pme)|participantes\b|nomina\b|medios\s+de\s+verificacion|checklist(?:\s+de\s+verificacion)?|evaluacion\s+de\s+la\s+jornada|resultados\s+esperados|objetivos?\s+especific\w*|firma\s+(?:de\s+la\s+)?directora)\b|\b(?:\d+(?:\.\d+)*\.?\s*)(?:vinculacion\s+con\s+el\s+pei|vinculacion\s+pei|vinculacion\s+pme|participantes\b|nomina\b|medios\s+de\s+verificacion|checklist|firma\s+(?:de\s+la\s+)?directora)\b)/,
    {
      minGoodLen: 80,
      requireHeading: true,
      bonusScore: (body) =>
        parseTimeRanges(body).length >= 2 ? 4 : parseSingleTimes(body).length >= 3 ? 2 : 0,
    },
  );
  const cronoSection = cronoParsed.found ? `${cronoParsed.heading} ${cronoParsed.body}` : '';

  const rawCronoRanges = cronoSection ? parseTimeRanges(cronoSection) : [];
  const cronoRanges = rawCronoRanges
    .filter((b) => !(rawCronoRanges.length > 1 && b.end - b.start >= 300))
    .sort((a, b) => a.start - b.start);

  const singleTimes = cronoSection ? parseSingleTimes(cronoSection) : [];
  const hasResponsableLabel = /(responsables?|encargad[oa]s?|a cargo|relator[ao]?s?|monitor[ao]?s?|facilitador[ao]?s?)/.test(
    cronoSection,
  );
  const responsibleRoles =
    cronoSection.match(
      /\b(directora|subdirectora|educadoras?|encargad[oa]s?|convivencia|comite|comision|bienestar|equipo|monitor[ao]?s?|relator[ao]?s?|expositor[ao]?s?|facilitador[ao]?s?|especialistas?|talleristas?|secretaria|asistentes?|tecnic[oa]s?|parvulos?|manipulador[ao]?s?|auxiliar(?:es)?|docentes?|psicolog[oa]s?|enfermer[oa]s?|kinesiolog[oa]s?|fonoaudiolog[oa]s?|trabajador[ao]s?\s+social|prevencionista|sostenedor|profesional(?:es)?|dupla|coordinador[ao]?s?|directiva|jefatura|personal|funcionari[oa]s?|participantes|todos|todas|todo el equipo|slep|epa)\b/g,
    ) || [];
  const hasActivityTerms =
    /(actividad|apertura|bienvenida|inicio|recepcion|taller|plenario|cierre|evaluacion|descripcion|reflexion|pausa|pausa activa|cafe|coffee|colacion|break|descanso|receso|almuerzo|registro|analisis|dinamica|exposicion|trabajo grupal|acuerdos|desayuno|conversatorio|capacitacion|presentacion|charla|video|foro|debate|modulo|bloque|mesa|socializacion|retroalimentacion|compromisos|sintesis|resumen|conclusiones|encuesta|salida|despedida|firma|elaboracion|revision|planificacion|organizacion|ordenamiento|ambientacion|decoracion|preparacion|autocuidado|yoga|celebracion|aniversario|acto|juego|ejercicio|lectura|estudio)/.test(
      cronoSection,
    );

  const missingCrono: string[] = [];
  const cronoIssues: string[] = [];

  if (!cronoSection) {
    missingSectionCount += 1;
    const docHasUnheadedTimes = parseTimeRanges(norm).length >= 2;
    cronoIssues.push(
      docHasUnheadedTimes
        ? 'No se encontró ningún apartado titulado «Cronograma de Actividades»: el documento presenta bloques u horarios sin un título de sección claro. Agrega el encabezado «Cronograma de Actividades» (requerido según las Orientaciones oficiales, Anexo 1 y Anexo 2).'
        : 'No se encontró ningún apartado titulado «Cronograma de Actividades» con bloques horarios continuos y responsables (requerido según las Orientaciones oficiales, Anexo 1 y Anexo 2).',
    );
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
      const jornadaDurationMin = validJornadaRange
        ? validJornadaRange.end - validJornadaRange.start
        : cronoRanges[cronoRanges.length - 1].end - cronoRanges[0].start;
      const minExpectedBlocks = jornadaDurationMin > 270 ? 4 : 3;
      if (cronoRanges.length < minExpectedBlocks) {
        cronoIssues.push(
          `El cronograma tiene solo ${cronoRanges.length} bloques para una jornada extensa; desglosa las actividades en al menos ${minExpectedBlocks} bloques específicos.`,
        );
      }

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

  // 7. Vinculación con PEI / PME (requiere apartado propio titulado, no menciones dentro del cronograma)
  const peiStartRe =
    /(?:\b(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)\s*)?(?:vinculacion\s+(?:con\s+el\s+)?(?:pei|pme)(?:\s*\/\s*(?:pei|pme))?|articulacion\s+(?:con\s+el\s+)?(?:pei|pme)(?:\s*\/\s*(?:pei|pme))?|alineamiento\s+(?:con\s+el\s+)?(?:pei|pme)(?:\s*\/\s*(?:pei|pme))?|\bpei\s*\/\s*pme\b)\b/g;
  const peiEndRe =
    /(?:^|\n)\s*(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+\.)?\s*(?:fundamentacion|objetivos?\s+general(?:es)?|cronograma(?:\s+de\s+actividades)?|programa\s+de\s+actividades|itinerario|participantes\b|nomina\b|medios\s+de\s+verificacion|checklist(?:\s+de\s+verificacion)?|firma\s+(?:de\s+la\s+)?directora|observaciones\s*:|anexos?\b)/;

  const peiDimensionRe =
    /(?:gestion pedagogica|liderazgo|convivencia(?:\s+(?:escolar|educativa|interna))?|gestion de la convivencia|formacion y convivencia|gestion de recursos|gestion curricular|gestion institucional|gestion administrativa|recursos humanos|clima organizacional|familia y comunidad|dimension\s*(?:pme|pei)?\s*[:\-–—]?\s*(?:de\s+(?:la\s+|los\s+|el\s+)?)?(?!(?:accion|acciones|meta|metas|participantes|checklist|medios|firma)\b)[a-z]{4,})/;

  const peiActionLabelRe =
    /(?:accion(?:es)?\s*\/\s*meta(?:s)?|accion(?:es)?(?:\s*(?:n[°ºo.]?\s*\d+|\(\s*\w+\s*\)))?|meta(?:s)?(?:\s*(?:n[°ºo.]?\s*\d+|\(\s*\w+\s*\)))?|objetivos?\s+estrategic[oa]s?|objetivos?\s+institucional(?:es)?|subdimension(?:es)?|lineas?\s+de\s+accion|practicas?|estrategias?|indicador(?:es)?|tributa\s+a(?:\s+la)?|plan\s+de\s+mejora|foco|eje)\s*[:\-–—]?\s*([^\n]{3,})/;

  const peiActionProseRe =
    /(?:desarrollo profesional|bienestar del personal|meta anual|accion de mejora|fortalecimiento del clima|mejora de la calidad|calidad educativa|capacitacion del equipo|gestion pedagogica institucional|trabajo colaborativo|practicas pedagogicas|satisfaccion laboral|clima laboral|proteccion infantil|buen trato)/;

  const hasValidPeiAction = (text: string): boolean => {
    const labelMatch = text.match(peiActionLabelRe);
    if (labelMatch) {
      const value = labelMatch[1]
        .replace(/["'“”«»()[\]_:\-–—•·|/\\]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const alnumLen = value.replace(/[^a-z0-9]/g, '').length;
      if (
        alnumLen >= 4 &&
        !/^(participantes|nomina|checklist|medios|firma|dimension|no aplica|pendiente|por definir)\b/.test(
          value,
        )
      ) {
        return true;
      }
    }
    // Accept natural-prose descriptions (like SLEP Aconcagua Anexo 1) when text is substantive
    return text.length >= 60 && peiActionProseRe.test(text);
  };

  const peiExcludeRanges: Array<[number, number]> = cronoParsed.found
    ? [[cronoParsed.startIdx, cronoParsed.endIdx]]
    : [];

  const peiParsed = extractSectionByHeading(lineNorm, peiStartRe, peiEndRe, {
    minGoodLen: 40,
    requireHeading: true,
    excludeRanges: peiExcludeRanges,
    bonusScore: (body) =>
      (peiDimensionRe.test(body) ? 4 : 0) + (hasValidPeiAction(body) ? 4 : 0),
  });
  const peiBody = peiParsed.body;
  const peiSection = peiParsed.found ? `${peiParsed.heading} ${peiBody}` : '';

  const peiIssues: string[] = [];
  if (!peiSection) {
    missingSectionCount += 1;
    const mentionsIsolated = /\b(dimension(?:es)?|accion(?:es)?|metas?|pei|pme)\b/.test(norm);
    peiIssues.push(
      mentionsIsolated
        ? 'no se encontró un apartado independiente titulado «Vinculación con el PEI / PME» (requerido según las Orientaciones oficiales, Anexo 1 y Anexo 2). Se detectaron menciones aisladas a dimensiones, acciones o metas dentro del documento o cronograma, pero debes presentarlas en una sección propia indicando explícitamente la Dimensión PME y la Acción o Meta a la que tributa esta jornada'
        : 'no se encontró ningún apartado titulado «Vinculación con el PEI / PME» (requerido según las Orientaciones oficiales, Anexo 1 y Anexo 2), indicando la Dimensión PME y la Acción o Meta a la que tributa esta jornada',
    );
  } else {
    const hasDimensionNamed = peiDimensionRe.test(peiBody);
    const hasAccionContent = hasValidPeiAction(peiBody);
    const preview = peiBody
      ? ` (texto analizado: "${peiBody.slice(0, 90)}${peiBody.length > 90 ? '...' : ''}")`
      : ' (no se detectó texto bajo el título)';
    if (!hasDimensionNamed) {
      peiIssues.push(
        `indica claramente la Dimensión PME (ej.: Gestión Pedagógica, Liderazgo, Convivencia o Gestión de Recursos)${preview}`,
      );
    }
    if (!hasAccionContent) {
      peiIssues.push(
        `detalla la Acción o Meta concreta del PEI/PME a la que tributa esta jornada${!hasDimensionNamed ? '' : preview}`,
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
        ? `Vinculación PEI/PME completa en apartado propio con Dimensión y Acción/Meta especificadas (${peiBody.length} caracteres analizados).`
        : !peiSection
          ? `Falta el apartado obligatorio: ${peiIssues[0]}.`
          : `Falta completar en Vinculación PEI/PME: ${peiIssues.join('; ')}.`,
  });

  // 10. Firma Directora y Fecha de Entrega REAL
  const hasFirmaDirectora =
    /(firma\s*(?:de\s*la\s*)?directora|directora\s*firma|\bfirma\b.{0,30}\bdirectora\b|\bdirectora\b.{0,25}\bfirma\b)/.test(
      norm,
    );

  const fechaEntregaLabelRe =
    /\bfecha\s*(?:de\s*)?(?:entrega|envio|solicitud|presentacion)\b/g;
  const firmaAnchorRe =
    /\b(?:fecha\s*(?:de\s*)?(?:entrega|envio|solicitud|presentacion)|firma\s*(?:de\s*la\s*)?directora)\b/g;

  const hasFechaEntregaLabel = fechaEntregaLabelRe.test(norm);
  const fechaEntregaDates: ParsedDate[] = [];
  for (const m of norm.matchAll(firmaAnchorRe)) {
    const idx = m.index ?? 0;
    const slice = norm.slice(Math.max(0, idx - 120), idx + 320);
    const dates = extractDates(slice);
    if (dates.length > 0) {
      fechaEntregaDates.push(...dates);
    }
  }
  const hasRealFechaEntrega = hasFechaEntregaLabel && fechaEntregaDates.length > 0;
  const bestDeliveryDate =
    fechaEntregaDates.length > 0 ? fechaEntregaDates[fechaEntregaDates.length - 1] : null;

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
        ? `Incluye espacio para Firma de la Directora y Fecha de Entrega (${bestDeliveryDate!.raw}).`
        : `Falta completar: ${missingFirma.join(' y ')}.`,
  });

  // 11. Plazo de anticipación (OBLIGATORIO)
  const requiredBusinessDays = modality === 'A' ? 10 : 5;
  const businessDaysLeft = effectiveDateForLeadTime
    ? countBusinessDaysUntil(effectiveDateForLeadTime)
    : null;
  let plazoStatus: PlanningCriterionStatus = 'no_cumple';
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

  // 12. Disposición común (informativo)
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
    : missingSectionCount > 0
      ? `Cumple ${passedCount} de ${requiredCriteria.length} criterios obligatorios. Faltan ${missingSectionCount} ${missingSectionCount === 1 ? 'apartado obligatorio' : 'apartados obligatorios'} con su título según las Orientaciones oficiales (Anexo 1 y Anexo 2). Revisa cada observación marcada como "No cumple".`
      : `Cumple ${passedCount} de ${requiredCriteria.length} criterios obligatorios. Revisa cada observación marcada como "No cumple", corrige el documento y vuelve a intentarlo.`;

  return {
    approved,
    modality,
    modalityDetected,
    summary,
    criteria,
    reviewedAt: new Date().toISOString(),
  };
}

export async function reviewPlanningFileDetailed(
  file: File,
  options: {
    modality: PlanningModality;
    gardenName?: string;
    suspensionDate?: string;
  },
): Promise<{ result: PlanningReviewResult; extractedText: string }> {
  if (!file || file.size === 0) {
    throw new Error('El archivo seleccionado está vacío o no pudo leerse.');
  }
  if (file.size > MAX_REVIEW_BYTES) {
    throw new Error(
      'El archivo supera los 15 MB permitidos para la revisión automática. Exporta un PDF más liviano.',
    );
  }

  const fileKind = detectFileKind(file);
  if (fileKind === 'doc') {
    throw new Error(
      'El formato antiguo (.doc) no admite lectura automática. Guarda el documento como PDF o Word (.docx) y vuelve a intentarlo.',
    );
  }
  if (fileKind === 'image') {
    throw new Error(
      'Para revisar automáticamente el contenido se necesita un PDF o Word (.docx) con texto seleccionable. Exporta tu planificación como PDF o .docx e intenta nuevamente.',
    );
  }
  if (fileKind !== 'pdf' && fileKind !== 'docx') {
    throw new Error(
      'Formato no compatible. Selecciona tu planificación en formato PDF o Word (.docx) con texto seleccionable.',
    );
  }

  let extractedText = '';
  try {
    if (fileKind === 'pdf') {
      extractedText = await extractPdfTextInBrowser(file);
    } else {
      extractedText = await extractDocxTextInBrowser(file);
    }
  } catch {
    throw new Error(
      'No se pudo leer el contenido del archivo. Asegúrate de que no esté dañado ni protegido con contraseña e intenta nuevamente.',
    );
  }

  if (extractedText.length < 30) {
    throw new Error(
      'No se pudo extraer texto legible del archivo (puede ser un documento escaneado como imagen). Exporta tu planificación directamente desde Word o Google Docs como PDF o .docx e intenta nuevamente.',
    );
  }

  const result = evaluatePlanningText(
    extractedText,
    options.modality,
    options.gardenName || '',
    options.suspensionDate || '',
  );
  return { result, extractedText };
}

export async function reviewPlanningFile(
  file: File,
  options: {
    modality: PlanningModality;
    gardenName?: string;
    suspensionDate?: string;
  },
): Promise<PlanningReviewResult> {
  const { result } = await reviewPlanningFileDetailed(file, options);
  return result;
}
