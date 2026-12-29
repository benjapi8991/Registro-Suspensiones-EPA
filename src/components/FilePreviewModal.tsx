import { useEffect, useMemo } from 'react';
import { Download, FileText, X } from 'lucide-react';
import { formatFileSize } from '../data/gardens';
import type { AttachmentKind, PlanningAuthorization, StoredFileMeta } from '../types';
import { PdfCanvasViewer } from './PdfCanvasViewer';

interface FilePreviewModalProps {
  open: boolean;
  gardenName: string;
  kind: AttachmentKind;
  fileMeta: StoredFileMeta | null;
  planningAuthorization?: PlanningAuthorization | null;
  dataUrl: string | null;
  loading: boolean;
  onClose: () => void;
  onDownload: () => void;
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const header = parts[0];
    const mimeMatch = header.match(/data:([^;]+);/);
    const mime = mimeMatch?.[1] || fallbackMime || 'application/octet-stream';
    const isBase64 = header.includes(';base64');
    if (!isBase64) {
      return new Blob([decodeURIComponent(parts[1])], { type: mime });
    }
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export function FilePreviewModal({
  open,
  gardenName,
  kind,
  fileMeta,
  planningAuthorization,
  dataUrl,
  loading,
  onClose,
  onDownload,
}: FilePreviewModalProps) {
  const fileName = fileMeta?.name || 'documento';
  const fileMime = (fileMeta?.type || '').toLowerCase();
  const lowerName = fileName.toLowerCase();

  const isImage =
    fileMime.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName);
  const isPdf =
    fileMime === 'application/pdf' || lowerName.endsWith('.pdf');

  const blobUrl = useMemo(() => {
    if (!open || !dataUrl) return null;
    const blob = dataUrlToBlob(
      dataUrl,
      isPdf ? 'application/pdf' : fileMeta?.type || 'application/octet-stream',
    );
    if (!blob) return null;
    return URL.createObjectURL(blob);
  }, [open, dataUrl, isPdf, fileMeta?.type]);

  useEffect(() => {
    return () => {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
    };
  }, [blobUrl]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !fileMeta) return null;

  const kindLabel = kind === 'planning' ? 'Planificación' : 'Evidencia';
  const displayUrl = blobUrl || dataUrl || '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-preview-title"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="file-preview-title"
              className="font-bold text-sm sm:text-base text-slate-900 truncate"
              title={fileName}
            >
              {kindLabel}: {fileName}
            </h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {gardenName}
              {fileMeta.size ? ` · ${formatFileSize(fileMeta.size)}` : ''}
              {kind === 'planning'
                ? fileMeta.webApproved
                  ? ' · Visada por la página web'
                  : ' · No visada por la página web'
                : ''}
              {kind === 'planning'
                ? planningAuthorization?.status === 'autorizada'
                  ? ' · Autorizada'
                  : planningAuthorization?.status === 'no_autorizada'
                    ? ' · No autorizada'
                    : ' · Pendiente de autorización'
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!dataUrl}
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Descargar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
              aria-label="Cerrar vista previa"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Viewport */}
        <div
          className={`flex-1 min-h-0 bg-slate-100 ${
            isPdf && !loading && dataUrl
              ? 'flex flex-col overflow-hidden'
              : 'flex items-center justify-center overflow-auto p-4'
          }`}
        >
          {loading ? (
            <p className="text-sm font-medium text-slate-500">
              Cargando vista previa...
            </p>
          ) : !dataUrl ? (
            <div className="max-w-md text-center space-y-2 bg-white border border-slate-200 rounded-xl p-6">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900">
                Archivo no disponible en este navegador
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Este adjunto fue subido desde otro dispositivo. Para visualizarlo aquí,
                restaura un respaldo JSON que incluya los adjuntos o solicita el archivo.
              </p>
            </div>
          ) : isImage ? (
            <img
              src={displayUrl}
              alt={fileName}
              className="max-h-full max-w-full object-contain rounded-lg shadow-xs bg-white"
            />
          ) : isPdf ? (
            <PdfCanvasViewer
              url={displayUrl}
              downloadFilename={fileName}
              onDownload={onDownload}
            />
          ) : (
            <div className="max-w-md w-full text-center space-y-4 bg-white border border-slate-200 rounded-xl p-8">
              <FileText className="w-10 h-10 text-blue-700 mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-slate-900 break-words">{fileName}</p>
                <p className="text-xs text-slate-500">
                  {fileMeta.type || 'Documento'}
                  {fileMeta.size ? ` · ${formatFileSize(fileMeta.size)}` : ''}
                </p>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Este formato de archivo no admite vista previa directa dentro del
                navegador. Puedes descargarlo para abrirlo en Word u otra aplicación.
              </p>
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Descargar archivo</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
