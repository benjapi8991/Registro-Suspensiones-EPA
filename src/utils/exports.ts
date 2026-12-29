import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  formatDateCL,
  GARDENS,
  getGardenStats,
  getTypeLabel,
} from '../data/gardens';
import { OFICIO_LOGO_BASE64 } from '../data/oficioLogo';
import type { SuspensionRecord } from '../types';

function base64ToUint8Array(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const BLACK_CELL_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '000000' },
};

export async function downloadOficioWord(
  record: SuspensionRecord,
  rbds: Record<string, string>,
): Promise<{ ok: boolean; error?: string }> {
  if (record.type === 'caue') {
    return { ok: false, error: 'Las suspensiones CAUE no generan oficio.' };
  }

  const rbdValue = record.rbd || rbds[record.garden] || '';
  const fechaFormateada = formatDateCL(record.date);
  const tipoTexto =
    record.type === 'emergencia' ? 'emergencia' : 'capacitación';

  const logoBytes = base64ToUint8Array(OFICIO_LOGO_BASE64);

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Calibri',
            size: 22,
            color: '000000',
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 12240, // US Letter 8.5 in
              height: 15840, // US Letter 11 in
            },
            margin: {
              top: 1620,
              bottom: 1417,
              left: 1702, // 85.1pt = 3.0cm
              right: 1700, // 85.0pt = 3.0cm
            },
          },
        },
        children: [
          // Logo oficial Servicio Local de Educación Pública Aconcagua (exacto al PDF)
          new Paragraph({
            indent: { left: 314 },
            spacing: { before: 0, after: 120 },
            children: [
              new ImageRun({
                type: 'png',
                data: logoBytes,
                transformation: {
                  width: 90,
                  height: 81,
                },
              }),
            ],
          }),

          // Bloque derecho: OFICIO ORDINARIO N°, ANT., MAT., San Felipe
          new Paragraph({
            indent: { left: 4920 },
            spacing: { before: 120, after: 200 },
            children: [
              new TextRun({
                text: 'OFICIO ORDINARIO N°',
                font: 'Calibri',
                size: 20,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            indent: { left: 4920 },
            spacing: { before: 0, after: 200 },
            children: [
              new TextRun({
                text: 'ANT.: ',
                font: 'Calibri',
                size: 20,
                bold: true,
              }),
              new TextRun({
                text: '   Sin antecedente.',
                font: 'Calibri',
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            indent: { left: 4920 },
            spacing: { before: 0, after: 200 },
            children: [
              new TextRun({
                text: 'MAT.: ',
                font: 'Calibri',
                size: 20,
                bold: true,
              }),
              new TextRun({
                text: '  Informa suspensión de actividades',
                font: 'Calibri',
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            indent: { left: 4920 },
            spacing: { before: 0, after: 260 },
            children: [
              new TextRun({
                text: 'San Felipe',
                font: 'Calibri',
                size: 20,
                bold: true,
              }),
            ],
          }),

          // Bloque A: / DE: (alineado exactamente como el PDF)
          new Table({
            width: { size: 8838, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [680, 8158],
            borders: {
              top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
              insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 680, type: WidthType.DXA },
                    borders: NO_BORDER,
                    children: [
                      new Paragraph({
                        spacing: { before: 0, after: 0, line: 270 },
                        children: [
                          new TextRun({
                            text: 'A:',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 8158, type: WidthType.DXA },
                    borders: NO_BORDER,
                    children: [
                      new Paragraph({
                        spacing: { before: 0, after: 0, line: 270 },
                        children: [
                          new TextRun({
                            text: 'BEATRIZ LAGOS GUTIERREZ',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                      new Paragraph({
                        spacing: { before: 0, after: 440, line: 270 },
                        children: [
                          new TextRun({
                            text: 'DIRECTORA (S) REGIONAL JUNJI VALPARAISO',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
              new TableRow({
                children: [
                  new TableCell({
                    width: { size: 680, type: WidthType.DXA },
                    borders: NO_BORDER,
                    children: [
                      new Paragraph({
                        spacing: { before: 0, after: 0, line: 270 },
                        children: [
                          new TextRun({
                            text: 'DE:',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 8158, type: WidthType.DXA },
                    borders: NO_BORDER,
                    children: [
                      new Paragraph({
                        spacing: { before: 0, after: 0, line: 270 },
                        children: [
                          new TextRun({
                            text: 'ALEJANDRA MEZA VEAS',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                      new Paragraph({
                        spacing: { before: 0, after: 0, line: 270 },
                        children: [
                          new TextRun({
                            text: 'DIRECTORA EJECUTIVA (S)',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                      new Paragraph({
                        spacing: { before: 0, after: 0, line: 270 },
                        children: [
                          new TextRun({
                            text: 'SERVICIO LOCAL DE EDUCACIÓN PÚBLICA DEL ACONCAGUA',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),

          // Párrafo de cuerpo con sangría primera línea 1.25cm
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { firstLine: 708 },
            spacing: { before: 420, after: 280, line: 276 },
            children: [
              new TextRun({
                text: `Junto con saludar muy cordialmente y por medio del presente informo suspensión de actividades, por ${tipoTexto} del Jardín Infantil perteneciente al SLEP de Aconcagua:`,
                font: 'Calibri',
                size: 22,
              }),
            ],
          }),

          // Tabla de datos exacta al PDF (fondo blanco, bordes negros finos)
          new Table({
            width: { size: 8838, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            columnWidths: [3447, 972, 1414, 3005],
            rows: [
              new TableRow({
                height: { value: 520, rule: 'atLeast' },
                children: [
                  new TableCell({
                    width: { size: 3447, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.BOTTOM,
                    margins: { top: 60, bottom: 70, left: 100, right: 100 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: 'ESTABLECIMIENTO',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 972, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.TOP,
                    margins: { top: 60, bottom: 70, left: 80, right: 80 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: 'RBD',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 1414, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.TOP,
                    margins: { top: 60, bottom: 70, left: 80, right: 80 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: 'FECHAS',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 3005, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.TOP,
                    margins: { top: 60, bottom: 70, left: 100, right: 100 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: 'MOTIVO',
                            font: 'Calibri',
                            size: 22,
                            bold: true,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
              new TableRow({
                height: { value: 640, rule: 'atLeast' },
                children: [
                  new TableCell({
                    width: { size: 3447, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.CENTER,
                    margins: { top: 80, bottom: 80, left: 100, right: 100 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: record.garden.toUpperCase(),
                            font: 'Arial',
                            size: 20,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 972, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.CENTER,
                    margins: { top: 80, bottom: 80, left: 60, right: 60 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: rbdValue,
                            font: 'Arial',
                            size: 20,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 1414, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.TOP,
                    margins: { top: 80, bottom: 80, left: 60, right: 60 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: fechaFormateada,
                            font: 'Arial',
                            size: 20,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: 3005, type: WidthType.DXA },
                    borders: BLACK_CELL_BORDER,
                    verticalAlign: VerticalAlign.TOP,
                    margins: { top: 80, bottom: 80, left: 100, right: 100 },
                    children: [
                      new Paragraph({
                        alignment: AlignmentType.LEFT,
                        spacing: { before: 0, after: 0, line: 240 },
                        children: [
                          new TextRun({
                            text: record.reason,
                            font: 'Arial',
                            size: 20,
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),

          // Cierre (exacto al PDF)
          new Paragraph({
            indent: { left: 2832 },
            spacing: { before: 520, after: 280 },
            children: [
              new TextRun({
                text: 'Esperando una buena acogida',
                font: 'Calibri',
                size: 20,
              }),
            ],
          }),
          new Paragraph({
            indent: { left: 4280 },
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: 'Saluda atentamente a Ud.,',
                font: 'Calibri',
                size: 20,
              }),
            ],
          }),

          // Firma (exacta al PDF)
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { left: 1650 },
            spacing: { before: 1480, after: 0, line: 270 },
            children: [
              new TextRun({
                text: 'ALEJANDRA MEZA VEAS',
                font: 'Calibri',
                size: 22,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { left: 1650 },
            spacing: { before: 0, after: 0, line: 270 },
            children: [
              new TextRun({
                text: 'DIRECTORA EJECUTIVA (S)',
                font: 'Calibri',
                size: 22,
                bold: true,
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            indent: { left: 1650 },
            spacing: { before: 0, after: 0, line: 270 },
            children: [
              new TextRun({
                text: 'SERVICIO LOCAL DE EDUCACIÓN PÚBLICA DE ACONCAGUA',
                font: 'Calibri',
                size: 22,
                bold: true,
              }),
            ],
          }),
        ],
      },
    ],
  });

  try {
    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeGarden = record.garden
      .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ ]/g, '')
      .replace(/\s+/g, '_');
    const kindSlug = record.type === 'emergencia' ? 'emergencia' : 'capacitacion';
    a.href = url;
    a.download = `Oficio_suspension_${kindSlug}_${safeGarden}_${record.date}.docx`;
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
    return { ok: true };
  } catch {
    return { ok: false, error: 'No se pudo generar el archivo Word (.docx).' };
  }
}

export function exportToExcel(
  records: SuspensionRecord[],
  rbds: Record<string, string>,
): { ok: boolean; error?: string } {
  const list = records.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (list.length === 0) {
    return { ok: false, error: 'No hay suspensiones registradas para exportar.' };
  }

  const rows = list.map((r) => ({
    'Jardín Infantil': r.garden,
    RBD: r.rbd || rbds[r.garden] || '',
    Fecha: formatDateCL(r.date),
    Tipo: getTypeLabel(r.type),
    Jornada: r.duration === 'medio' ? 'Medio día (0.5)' : 'Día completo (1)',
    Motivo: r.reason || '',
    Evidencia: r.evidence ? r.evidence.name : 'Pendiente',
    Planificación:
      r.type === 'emergencia' || r.type === 'caue'
        ? 'No requiere'
        : r.planning
          ? r.planning.name
          : 'Pendiente',
    'Visada por la página web':
      r.type === 'emergencia' || r.type === 'caue'
        ? 'No aplica'
        : r.planning?.webApproved
          ? 'Sí'
          : 'No',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 36 },
    { wch: 10 },
    { wch: 12 },
    { wch: 32 },
    { wch: 18 },
    { wch: 44 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Suspensiones');

  const summaryRows = GARDENS.map((g) => {
    const s = getGardenStats(records, g);
    return {
      'Jardín Infantil': g,
      RBD: rbds[g] || '',
      'Días Cap./TTP Disp. (de 7)': s.capLeft,
      'Días Emergencia Disp. (de 7)': s.emgLeft,
      'Registros CAUE': s.caueCount,
      'Total Registros': s.total,
    };
  });

  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [
    { wch: 38 },
    { wch: 10 },
    { wch: 24 },
    { wch: 26 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen por Jardín');

  const today = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `Reporte_Suspensiones_EPA_SLEP_Aconcagua_${today}.xlsx`);
  return { ok: true };
}

export function exportToPDF(
  records: SuspensionRecord[],
  rbds: Record<string, string>,
): { ok: boolean; error?: string } {
  const list = records.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  if (list.length === 0) {
    return { ok: false, error: 'No hay suspensiones registradas para exportar.' };
  }

  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  const today = new Date().toLocaleDateString('es-CL');

  doc.setFillColor(29, 78, 216);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 56, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text('Reporte de Suspensiones 2027 — EPA SLEP Aconcagua', 32, 26);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Jardines Infantiles y Salas Cuna VTF  |  Generado el: ${today}  |  Total registros: ${list.length}`,
    32,
    43,
  );

  const bodyData = list.map((r) => [
    r.garden,
    r.rbd || rbds[r.garden] || '-',
    formatDateCL(r.date),
    getTypeLabel(r.type),
    r.duration === 'medio' ? 'Medio día' : 'Día completo',
    r.reason || '',
    r.evidence ? r.evidence.name : 'Pendiente',
    r.type === 'emergencia' || r.type === 'caue'
      ? 'No requiere'
      : r.planning
        ? r.planning.name
        : 'Pendiente',
  ]);

  autoTable(doc, {
    startY: 72,
    head: [['Jardín Infantil', 'RBD', 'Fecha', 'Tipo', 'Jornada', 'Motivo', 'Evidencia', 'Planificación']],
    body: bodyData,
    styles: { fontSize: 8, cellPadding: 5, overflow: 'linebreak' },
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [241, 245, 249] },
    margin: { left: 28, right: 28 },
  });

  const fileDate = new Date().toISOString().split('T')[0];
  doc.save(`Reporte_Suspensiones_EPA_SLEP_Aconcagua_${fileDate}.pdf`);
  return { ok: true };
}
