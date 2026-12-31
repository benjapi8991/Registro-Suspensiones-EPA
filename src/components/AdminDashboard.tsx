import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  AlertCircle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FileUp,
  Hash,
  Info,
  LogOut,
  Menu,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatBalanceNumber,
  formatDateCL,
  GARDENS,
  getDayValue,
  getDurationLabel,
  getGardenStats,
  getSuspensionDateStatus,
  LIMITS,
} from '../data/gardens';
import type {
  AdminNotificationDoc,
  AttachmentKind,
  PlanningAuthorizationStatus,
  SuspensionRecord,
  SuspensionType,
} from '../types';
import { BrandWordmark, EpaStripe } from './BrandMark';
import { GardenRbdPanel } from './GardenRbdPanel';
import { NotificationsBell } from './NotificationsBell';
import { OrientacionesSection } from './OrientacionesSection';
import { PlanningReviewerPanel } from './PlanningReviewerPanel';
import { TypeLabel } from './TypeLabel';

interface AdminDashboardProps {
  currentUserUid: string;
  userEmail: string;
  canEdit: boolean;
  isSuperAdmin: boolean;
  records: SuspensionRecord[];
  notifications: AdminNotificationDoc[];
  rbds: Record<string, string>;
  pendingRequestsCount: number;
  legacyRecordsCount: number;
  onExportExcel: () => void;
  onExportPDF: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onImportLegacy: () => void;
  onOpenNewRecord: (preselectedGarden: string) => void;
  onEditRecord: (record: SuspensionRecord) => void;
  onDeleteRecord: (record: SuspensionRecord) => void;
  onOpenUpload: (record: SuspensionRecord, kind: AttachmentKind) => void;
  onPreviewFile: (record: SuspensionRecord, kind: AttachmentKind) => void;
  onDownloadFile: (record: SuspensionRecord, kind: AttachmentKind) => void;
  onDownloadOficio: (record: SuspensionRecord) => void;
  onOpenAuthorization: (
    record: SuspensionRecord,
    initialStatus?: PlanningAuthorizationStatus,
  ) => void;
  onMarkNotificationRead: (notifId: string) => void;
  onMarkAllNotificationsRead: () => void;
  onSaveRbd: (gardenName: string, rbd: string) => Promise<void>;
  onSaveRbdsBatch: (entries: Array<{ gardenName: string; rbd: string }>) => Promise<void>;
  onOpenAccessManager: () => void;
  onLogout: () => void;
}

type AdminSection = 'gardens' | 'rbds' | 'records' | 'reviewer';

export function AdminDashboard({
  currentUserUid,
  userEmail,
  canEdit,
  isSuperAdmin,
  records,
  notifications,
  rbds,
  pendingRequestsCount,
  legacyRecordsCount,
  onExportExcel,
  onExportPDF,
  onBackup,
  onRestore,
  onImportLegacy,
  onOpenNewRecord,
  onEditRecord,
  onDeleteRecord,
  onOpenUpload,
  onPreviewFile,
  onDownloadFile,
  onDownloadOficio,
  onOpenAuthorization,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSaveRbd,
  onSaveRbdsBatch,
  onOpenAccessManager,
  onLogout,
}: AdminDashboardProps) {
  const [section, setSection] = useState<AdminSection>('gardens');
  const [search, setSearch] = useState('');
  const [filterGarden, setFilterGarden] = useState('');
  const [filterType, setFilterType] = useState<'' | SuspensionType>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const totals = useMemo(() => {
    const activeGardens = new Set<string>();
    let capUsed = 0;
    let emgUsed = 0;
    let caueCount = 0;

    for (const r of records) {
      activeGardens.add(r.garden);
      const val = getDayValue(r.duration);
      if (r.type === 'tecnico') capUsed += val;
      else if (r.type === 'emergencia') emgUsed += val;
      else if (r.type === 'caue') caueCount += 1;
    }

    return {
      totalRecords: records.length,
      activeGardens: activeGardens.size,
      capUsed,
      emgUsed,
      caueCount,
    };
  }, [records]);

  const matchingGardens = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GARDENS.filter((g) => {
      if (!q) return true;
      const rbd = (rbds[g] || '').toLowerCase();
      return g.toLowerCase().includes(q) || rbd.includes(q);
    });
  }, [search, rbds]);

  const rbdRegisteredCount = useMemo(
    () => GARDENS.filter((g) => Boolean((rbds[g] ?? '').trim())).length,
    [rbds],
  );

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records
      .filter((r) => {
        if (filterGarden && r.garden !== filterGarden) return false;
        if (filterType && r.type !== filterType) return false;
        if (q) {
          const hay = `${r.garden} ${r.rbd || rbds[r.garden] || ''} ${r.reason || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [records, filterGarden, filterType, search, rbds]);

  const selectedGardenStats = useMemo(
    () => (filterGarden ? getGardenStats(records, filterGarden) : null),
    [records, filterGarden],
  );

  const filteredDateCounts = useMemo(() => {
    let past = 0;
    let pending = 0;
    for (const r of filteredRecords) {
      if (getSuspensionDateStatus(r.date) === 'past') past += 1;
      else pending += 1;
    }
    return { past, pending };
  }, [filteredRecords]);

  function handleSelectGarden(gardenName: string) {
    setFilterGarden(gardenName);
    if (gardenName) {
      setSection('records');
    }
  }

  function handleRestoreChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      onRestore(file);
    }
    e.target.value = '';
  }

  const sidebarContent = (
    <div className="flex flex-col h-full justify-between p-5 gap-6">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <BrandWordmark compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Cerrar menú"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Navegación principal">
          <p className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400">
            Gestión 2027
          </p>
          <button
            type="button"
            onClick={() => {
              setFilterGarden('');
              setSection('gardens');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              section === 'gardens' && !filterGarden
                ? 'bg-blue-50 text-blue-800 font-semibold'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Jardines Infantiles</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {GARDENS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterGarden('');
              setSection('rbds');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              section === 'rbds' && !filterGarden
                ? 'bg-blue-50 text-blue-800 font-semibold'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Hash className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>RBD de jardines</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {rbdRegisteredCount}/{GARDENS.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('records');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              section === 'records' || Boolean(filterGarden)
                ? 'bg-blue-50 text-blue-800 font-semibold'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Suspensiones</span>
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {records.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFilterGarden('');
              setSection('reviewer');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              section === 'reviewer' && !filterGarden
                ? 'bg-indigo-50 text-indigo-800 font-semibold'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <ClipboardCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Revisar planificación</span>
            </span>
          </button>
        </nav>

        <div className="space-y-1 pt-4 border-t border-slate-200">
          <p className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400">
            Reportes
          </p>
          <button
            type="button"
            onClick={() => {
              onExportExcel();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            <span>Exportar Excel</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onExportPDF();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4 text-rose-700 shrink-0" aria-hidden="true" />
            <span>Exportar PDF</span>
          </button>
        </div>

        <div className="space-y-1 pt-4 border-t border-slate-200">
          <p className="px-3 pb-1.5 text-[11px] font-semibold text-slate-400">
            Datos y accesos
          </p>
          <button
            type="button"
            onClick={() => {
              onOpenAccessManager();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <span>Accesos</span>
            </span>
            {pendingRequestsCount > 0 && (
              <span className="text-xs font-mono font-bold tabular-nums text-amber-700">
                {pendingRequestsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              onBackup();
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
            <span>Respaldar (JSON)</span>
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FileUp className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                <span>Restaurar respaldo</span>
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreChange}
                className="hidden"
              />
              {legacyRecordsCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onImportLegacy();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>Subir locales ({legacyRecordsCount})</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="px-3 text-xs text-slate-500 min-w-0">
          <p className="font-semibold text-slate-700">
            {isSuperAdmin
              ? 'Encargada Principal'
              : canEdit
                ? 'Encargada (Editora)'
                : 'Encargada (Lectora)'}
          </p>
          <p className="mt-0.5 font-mono truncate" title={userEmail}>
            {userEmail}
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <EpaStripe sticky />

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 shrink-0 border-r border-slate-200 bg-white sticky top-[7px] h-[calc(100vh-7px)] overflow-y-auto">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full overflow-y-auto shadow-xl">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Top Bar */}
          <header className="sticky top-[7px] z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Abrir menú"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0 truncate">
                <span className="text-slate-500 whitespace-nowrap hidden sm:inline">
                  Suspensiones 2027
                </span>
                <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="font-bold text-slate-900 truncate font-display">
                  {filterGarden ||
                    (section === 'reviewer'
                      ? 'Revisor de planificaciones'
                      : section === 'rbds'
                        ? 'RBD de jardines infantiles'
                        : section === 'gardens'
                          ? '27 Jardines Infantiles'
                          : 'Registro general')}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <NotificationsBell
                currentUserUid={currentUserUid}
                notifications={notifications}
                onSelectNotification={(notif) => {
                  onMarkNotificationRead(notif.id);
                  setFilterGarden(notif.gardenName);
                  setFilterType('');
                  setSection('records');
                }}
                onMarkAllRead={onMarkAllNotificationsRead}
              />
              {canEdit ? (
                <button
                  type="button"
                  onClick={() => onOpenNewRecord(filterGarden)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Registrar suspensión</span>
                  <span className="sm:hidden">Registrar</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-semibold whitespace-nowrap shrink-0">
                  <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Modo lectura</span>
                </span>
              )}
            </div>
          </header>

          {/* Content */}
          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-[1400px] w-full mx-auto">
            {section === 'reviewer' && !filterGarden ? (
              <PlanningReviewerPanel />
            ) : section === 'rbds' && !filterGarden ? (
              <GardenRbdPanel
                rbds={rbds}
                records={records}
                canEdit={canEdit}
                onSelectGarden={handleSelectGarden}
                onSaveRbd={onSaveRbd}
                onSaveRbdsBatch={onSaveRbdsBatch}
              />
            ) : (
              <>
            {/* KPI Overview Strip */}
            {!filterGarden ? (
              <section
                aria-label="Resumen general"
                className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
              >
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Total suspensiones</p>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                    {totals.totalRecords}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {totals.activeGardens} de {GARDENS.length} jardines
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Días Cap. / TTP usados</p>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                    {formatBalanceNumber(totals.capUsed)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Tope {LIMITS.tecnico} (4 jardín · 3 Servicio Local de Educación Pública de Aconcagua)
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Días Emergencia usados</p>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-rose-700 mt-1">
                    {formatBalanceNumber(totals.emgUsed)}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Tope {LIMITS.emergencia} por jardín</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
                  <p className="text-xs font-medium text-slate-500">Registros CAUE</p>
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-indigo-700 mt-1">
                    {totals.caueCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">1 día o 2 medios días/mes</p>
                </div>
              </section>
            ) : (
              selectedGardenStats && (
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setFilterGarden('');
                          setSection('gardens');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Todos los jardines</span>
                      </button>
                      <div className="min-w-0">
                        <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                          {filterGarden}
                        </h1>
                        <p className="text-xs text-slate-500 font-mono">
                          {rbds[filterGarden]
                            ? `RBD ${rbds[filterGarden]}`
                            : 'RBD pendiente de asignar'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">
                        Días Cap. / TTP disponibles
                      </p>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-3xl font-bold font-mono tabular-nums text-amber-700">
                          {formatBalanceNumber(selectedGardenStats.capLeft)}
                        </span>
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          / {LIMITS.tecnico}
                        </span>
                      </div>
                      <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all"
                          style={{
                            width: `${Math.min(100, (selectedGardenStats.capUsed / LIMITS.tecnico) * 100)}%`,
                          }}
                        />
                      </div>
                      <p className="text-xs text-slate-500 mt-2">
                        4 días del jardín · 3 días jornadas Servicio Local de Educación Pública de Aconcagua
                      </p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">
                        Días Emergencia disponibles
                      </p>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-3xl font-bold font-mono tabular-nums text-rose-700">
                          {formatBalanceNumber(selectedGardenStats.emgLeft)}
                        </span>
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          / {LIMITS.emergencia}
                        </span>
                      </div>
                      <div className="mt-3 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full bg-rose-500 transition-all"
                          style={{
                            width: `${Math.min(100, (selectedGardenStats.emgUsed / LIMITS.emergencia) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <p className="text-xs font-medium text-slate-500">Registros CAUE</p>
                      <div className="flex items-baseline gap-2 mt-1">
                        <span className="text-3xl font-bold font-mono tabular-nums text-indigo-700">
                          {selectedGardenStats.caueCount}
                        </span>
                        <span className="text-xs text-slate-500">
                          ({formatBalanceNumber(selectedGardenStats.caueDaysUsed)} días acumulados)
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-3">
                        Tope: 1 día completo o 2 medios días/mes
                      </p>
                    </div>
                  </div>
                </section>
              )
            )}

            <div className="flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 text-xs text-sky-950 leading-relaxed">
              <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong>Días de capacitación:</strong> Los jardines infantiles tendrán{' '}
                <strong>4 días</strong> de suspensión por capacitación, ya que{' '}
                <strong>3 de los 7 días</strong> serán utilizados para jornadas que se
                gestionarán desde el{' '}
                <strong>Servicio Local de Educación Pública de Aconcagua</strong>.
              </p>
            </div>

            {/* Search & Filters Toolbar */}
            <section className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por jardín, RBD o motivo..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <select
                  aria-label="Filtrar por jardín"
                  value={filterGarden}
                  onChange={(e) => handleSelectGarden(e.target.value)}
                  className="flex-1 sm:w-56 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Todos los jardines</option>
                  {GARDENS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filtrar por tipo"
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as '' | SuspensionType)}
                  className="flex-1 sm:w-52 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">Todos los tipos</option>
                  <option value="emergencia">Emergencia</option>
                  <option value="tecnico">Cap. / Trabajo Técnico Pedagógico</option>
                  <option value="caue">CAUE</option>
                </select>
              </div>
            </section>

            {/* 27 Gardens Directory */}
            {section === 'gardens' && !filterGarden && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Directorio de jardines infantiles
                    </h2>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      {matchingGardens.length} establecimientos · {rbdRegisteredCount} de{' '}
                      {GARDENS.length} con RBD registrado
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('rbds')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-semibold text-blue-800 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Hash className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{canEdit ? 'Ingresar / editar RBD' : 'Ver listado de RBD'}</span>
                  </button>
                </div>

                {matchingGardens.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
                    No se encontraron establecimientos que coincidan con tu búsqueda.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                    {matchingGardens.map((garden) => {
                      const s = getGardenStats(records, garden);
                      return (
                        <button
                          key={garden}
                          type="button"
                          onClick={() => handleSelectGarden(garden)}
                          className="text-left bg-white border border-slate-200 hover:border-blue-400 rounded-xl p-4 transition-colors cursor-pointer flex flex-col justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <div className="space-y-0.5">
                            <p className="font-semibold text-sm text-slate-900 leading-snug">
                              {garden}
                            </p>
                            <p className="text-xs text-slate-500 font-mono tabular-nums">
                              {rbds[garden] ? `RBD ${rbds[garden]}` : 'Sin RBD'}
                              {' · '}
                              {s.total} {s.total === 1 ? 'registro' : 'registros'}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 text-xs font-mono tabular-nums pt-2 border-t border-slate-100">
                            <span className="text-amber-700 font-semibold">
                              Cap {formatBalanceNumber(s.capLeft)}/{LIMITS.tecnico}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-rose-700 font-semibold">
                              Emg {formatBalanceNumber(s.emgLeft)}/{LIMITS.emergencia}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-indigo-700 font-semibold">
                              CAUE {s.caueCount}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Records Table */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-sm font-bold text-slate-900">
                      Registro de suspensiones
                    </h2>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {filteredRecords.length}{' '}
                      {filteredRecords.length === 1 ? 'registro' : 'registros'}
                    </span>
                  </div>
                  {filteredRecords.length > 0 && (
                    <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
                      <span className="inline-flex items-center gap-1.5 text-emerald-800">
                        <span
                          className="w-2.5 h-2.5 rounded-xs bg-emerald-500 border border-emerald-600/30 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Realizadas ({filteredDateCounts.past})</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-amber-800">
                        <span
                          className="w-2.5 h-2.5 rounded-xs bg-amber-400 border border-amber-600/30 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Pendientes ({filteredDateCounts.pending})</span>
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={onExportPDF}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {filteredRecords.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-3">
                  <p className="text-sm text-slate-600 font-medium">
                    No hay registros de suspensiones que coincidan con los filtros actuales.
                  </p>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onOpenNewRecord(filterGarden)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Registrar primera suspensión</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <th className="px-4 py-3">Jardín Infantil</th>
                          <th className="px-4 py-3">Fecha</th>
                          <th className="px-4 py-3">Tipo y jornada</th>
                          <th className="px-4 py-3">Motivo</th>
                          <th className="px-4 py-3">Evidencia</th>
                          <th className="px-4 py-3">Planificación</th>
                          <th className="px-4 py-3">Autorización</th>
                          <th className="px-4 py-3 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredRecords.map((r) => {
                          const isCaue = r.type === 'caue';
                          const isEmergencia = r.type === 'emergencia';
                          const rbdText = r.rbd || rbds[r.garden];
                          const dateStatus = getSuspensionDateStatus(r.date);
                          const isPast = dateStatus === 'past';

                          return (
                            <tr
                              key={r.id}
                              className={`border-l-4 transition-colors ${
                                isPast
                                  ? 'border-l-emerald-500 bg-emerald-50/55 hover:bg-emerald-50/90'
                                  : 'border-l-amber-400 bg-amber-50/60 hover:bg-amber-50'
                              }`}
                            >
                              <td className="px-4 py-3 align-top">
                                <p className="font-semibold text-slate-900 text-xs sm:text-sm leading-snug">
                                  {r.garden}
                                </p>
                                {rbdText && (
                                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                                    RBD {rbdText}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3 align-top whitespace-nowrap font-mono tabular-nums text-xs sm:text-sm text-slate-800">
                                <span>{formatDateCL(r.date)}</span>
                                <span
                                  className={`block font-sans text-[11px] font-semibold mt-0.5 ${
                                    isPast ? 'text-emerald-700' : 'text-amber-800'
                                  }`}
                                >
                                  {isPast
                                    ? 'Ya pasó'
                                    : dateStatus === 'today'
                                      ? 'Hoy · Pendiente'
                                      : 'Pendiente'}
                                </span>
                              </td>
                              <td className="px-4 py-3 align-top whitespace-nowrap">
                                <TypeLabel type={r.type} />
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {getDurationLabel(r.duration)}
                                </p>
                              </td>
                              <td className="px-4 py-3 align-top text-xs sm:text-sm text-slate-700 max-w-xs leading-relaxed">
                                {r.reason}
                              </td>
                              <td className="px-4 py-3 align-top whitespace-nowrap">
                                {r.evidence ? (
                                  <div className="flex flex-col gap-1">
                                    <button
                                      type="button"
                                      onClick={() => onPreviewFile(r, 'evidence')}
                                      className="text-left text-xs font-medium text-emerald-700 hover:underline truncate max-w-[150px] cursor-pointer"
                                      title={`Previsualizar ${r.evidence.name}`}
                                    >
                                      {r.evidence.name}
                                    </button>
                                    <div className="flex items-center gap-2.5 text-xs">
                                      <button
                                        type="button"
                                        onClick={() => onPreviewFile(r, 'evidence')}
                                        className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline cursor-pointer"
                                      >
                                        <Eye className="w-3 h-3" aria-hidden="true" />
                                        <span>Ver</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDownloadFile(r, 'evidence')}
                                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                                      >
                                        <Download className="w-3 h-3" aria-hidden="true" />
                                        <span>Descargar</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : canEdit ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenUpload(r, 'evidence')}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                                  >
                                    <Upload className="w-3 h-3" aria-hidden="true" />
                                    <span>Subir</span>
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">Sin archivo</span>
                                )}
                              </td>
                              <td className="px-4 py-3 align-top whitespace-nowrap">
                                {isEmergencia || isCaue ? (
                                  <span className="text-xs text-slate-400">No requiere</span>
                                ) : r.planning ? (
                                  <div className="flex flex-col gap-1">
                                    <button
                                      type="button"
                                      onClick={() => onPreviewFile(r, 'planning')}
                                      className="text-left text-xs font-medium text-emerald-700 hover:underline truncate max-w-[150px] cursor-pointer"
                                      title={`Previsualizar ${r.planning.name}`}
                                    >
                                      {r.planning.name}
                                    </button>
                                    <div className="flex items-center gap-2.5 text-xs">
                                      <button
                                        type="button"
                                        onClick={() => onPreviewFile(r, 'planning')}
                                        className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline cursor-pointer"
                                      >
                                        <Eye className="w-3 h-3" aria-hidden="true" />
                                        <span>Ver</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDownloadFile(r, 'planning')}
                                        className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                                      >
                                        <Download className="w-3 h-3" aria-hidden="true" />
                                        <span>Descargar</span>
                                      </button>
                                    </div>
                                    {r.planning.webApproved ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>
                                          Visada por la página web
                                          {r.planning.reviewModality
                                            ? ` (Mod. ${r.planning.reviewModality})`
                                            : ''}
                                        </span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                        <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>No visada por la página web</span>
                                      </span>
                                    )}
                                  </div>
                                ) : canEdit ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenUpload(r, 'planning')}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                                  >
                                    <Upload className="w-3 h-3" aria-hidden="true" />
                                    <span>Subir</span>
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">Sin archivo</span>
                                )}
                              </td>
                              <td className="px-4 py-3 align-top">
                                {isEmergencia || isCaue ? (
                                  <span className="text-xs text-slate-400 whitespace-nowrap">
                                    No requiere
                                  </span>
                                ) : !r.planning && !r.planningAuthorization ? (
                                  <span className="text-xs text-slate-400 whitespace-nowrap">
                                    Sin planificación
                                  </span>
                                ) : (
                                  <div className="flex flex-col gap-1.5 min-w-[160px] max-w-[210px]">
                                    {r.planningAuthorization?.status === 'autorizada' ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 w-fit whitespace-nowrap">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>Autorizada</span>
                                      </span>
                                    ) : r.planningAuthorization?.status === 'no_autorizada' ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 w-fit whitespace-nowrap">
                                        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>No autorizada</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 w-fit whitespace-nowrap">
                                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>Pendiente autorización</span>
                                      </span>
                                    )}

                                    {r.planningAuthorization?.note && (
                                      <p
                                        className="text-[11px] text-slate-600 leading-snug line-clamp-2"
                                        title={r.planningAuthorization.note}
                                      >
                                        {r.planningAuthorization.note}
                                      </p>
                                    )}

                                    {canEdit && (
                                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <button
                                          type="button"
                                          onClick={() => onOpenAuthorization(r, 'autorizada')}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                                            r.planningAuthorization?.status === 'autorizada'
                                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                              : 'border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-800'
                                          }`}
                                        >
                                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                          <span>Autorizar</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onOpenAuthorization(r, 'no_autorizada')}
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                                            r.planningAuthorization?.status === 'no_autorizada'
                                              ? 'border-rose-300 bg-rose-50 text-rose-800'
                                              : 'border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-700 hover:text-rose-800'
                                          }`}
                                        >
                                          <XCircle className="w-3 h-3" aria-hidden="true" />
                                          <span>No autorizar</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {!isCaue ? (
                                    <button
                                      type="button"
                                      onClick={() => onDownloadOficio(r)}
                                      className="px-2.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                      Oficio Word
                                    </button>
                                  ) : (
                                    <span className="text-xs text-slate-400 pr-1">Sin oficio</span>
                                  )}
                                  {canEdit && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => onEditRecord(r)}
                                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                                        title="Editar registro"
                                        aria-label="Editar registro"
                                      >
                                        <Pencil className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onDeleteRecord(r)}
                                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                        title="Eliminar registro"
                                        aria-label="Eliminar registro"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card List */}
                  <div className="md:hidden divide-y divide-slate-200">
                    {filteredRecords.map((r) => {
                      const isCaue = r.type === 'caue';
                      const isEmergencia = r.type === 'emergencia';
                      const rbdText = r.rbd || rbds[r.garden];
                      const dateStatus = getSuspensionDateStatus(r.date);
                      const isPast = dateStatus === 'past';

                      return (
                        <article
                          key={r.id}
                          className={`p-4 space-y-3 border-l-4 ${
                            isPast
                              ? 'border-l-emerald-500 bg-emerald-50/55'
                              : 'border-l-amber-400 bg-amber-50/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-slate-900 leading-snug">
                                {r.garden}
                              </p>
                              <p className="text-xs text-slate-600 font-mono tabular-nums mt-0.5">
                                {formatDateCL(r.date)}
                                {rbdText ? ` · RBD ${rbdText}` : ''}
                                <span
                                  className={`font-sans font-semibold ml-1.5 ${
                                    isPast ? 'text-emerald-700' : 'text-amber-800'
                                  }`}
                                >
                                  ·{' '}
                                  {isPast
                                    ? 'Ya pasó'
                                    : dateStatus === 'today'
                                      ? 'Hoy · Pendiente'
                                      : 'Pendiente'}
                                </span>
                              </p>
                            </div>
                            <TypeLabel type={r.type} />
                          </div>

                          <p className="text-sm text-slate-700 leading-relaxed">{r.reason}</p>
                          <p className="text-xs text-slate-500">{getDurationLabel(r.duration)}</p>

                          <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                            {r.evidence ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onPreviewFile(r, 'evidence')}
                                  className="inline-flex items-center gap-1 font-semibold text-blue-700 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Ver evidencia</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDownloadFile(r, 'evidence')}
                                  className="inline-flex items-center gap-1 font-medium text-slate-600 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Descargar</span>
                                </button>
                              </>
                            ) : canEdit ? (
                              <button
                                type="button"
                                onClick={() => onOpenUpload(r, 'evidence')}
                                className="inline-flex items-center gap-1 font-semibold text-blue-700 cursor-pointer"
                              >
                                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Subir evidencia</span>
                              </button>
                            ) : null}

                            {!isEmergencia && !isCaue && (
                              r.planning ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => onPreviewFile(r, 'planning')}
                                    className="inline-flex items-center gap-1 font-semibold text-indigo-700 cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Ver planificación</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDownloadFile(r, 'planning')}
                                    className="inline-flex items-center gap-1 font-medium text-slate-600 cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Descargar</span>
                                  </button>
                                  {r.planning.webApproved ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>Visada por la página web</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>No visada por la página web</span>
                                    </span>
                                  )}

                                  <div className="w-full pt-1.5 flex flex-wrap items-center gap-1.5">
                                    {r.planningAuthorization?.status === 'autorizada' ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>Autorizada</span>
                                      </span>
                                    ) : r.planningAuthorization?.status === 'no_autorizada' ? (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>No autorizada</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>Pendiente autorización</span>
                                      </span>
                                    )}
                                    {canEdit && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => onOpenAuthorization(r, 'autorizada')}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold cursor-pointer"
                                        >
                                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                          <span>Autorizar</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onOpenAuthorization(r, 'no_autorizada')}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-rose-800 text-[11px] font-semibold cursor-pointer"
                                        >
                                          <XCircle className="w-3 h-3" aria-hidden="true" />
                                          <span>No autorizar</span>
                                        </button>
                                      </>
                                    )}
                                    {r.planningAuthorization?.note && (
                                      <p className="w-full text-[11px] text-slate-600 leading-snug">
                                        {r.planningAuthorization.note}
                                      </p>
                                    )}
                                  </div>
                                </>
                              ) : (
                                <>
                                  {canEdit && (
                                    <button
                                      type="button"
                                      onClick={() => onOpenUpload(r, 'planning')}
                                      className="inline-flex items-center gap-1 font-semibold text-indigo-700 cursor-pointer"
                                    >
                                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Subir planificación</span>
                                    </button>
                                  )}
                                  {r.planningAuthorization?.status === 'no_autorizada' && (
                                    <div className="w-full pt-1 flex flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">
                                        <XCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        <span>No autorizada</span>
                                      </span>
                                      {canEdit && (
                                        <button
                                          type="button"
                                          onClick={() => onOpenAuthorization(r, 'autorizada')}
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-[11px] font-semibold cursor-pointer"
                                        >
                                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                          <span>Autorizar</span>
                                        </button>
                                      )}
                                      {r.planningAuthorization.note && (
                                        <p className="w-full text-[11px] text-slate-600 leading-snug">
                                          {r.planningAuthorization.note}
                                        </p>
                                      )}
                                    </div>
                                  )}
                                </>
                              )
                            )}
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            {!isCaue && (
                              <button
                                type="button"
                                onClick={() => onDownloadOficio(r)}
                                className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                Oficio Word
                              </button>
                            )}
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditRecord(r)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteRecord(r)}
                                  className="px-3 py-1.5 rounded-lg text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                                >
                                  Eliminar
                                </button>
                              </>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
              </>
            )}

            <OrientacionesSection compact />
          </main>
        </div>
      </div>
    </div>
  );
}
