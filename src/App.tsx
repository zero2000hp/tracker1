import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Printer,
  Upload,
} from 'lucide-react';
import { CatalogSection } from './components/CatalogSection';
import { ClipboardExcelModal } from './components/ClipboardExcelModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImportExcelModal } from './components/ImportExcelModal';
import { LessonEditModal } from './components/LessonEditModal';
import { OverviewSection } from './components/OverviewSection';
import { PrintReport } from './components/PrintReport';
import { TeamEditModal } from './components/TeamEditModal';
import { TeamsSection } from './components/TeamsSection';
import { buildDefaultSettings, formatLessonCode } from './data/seedData';
import {
  buildClipboardTsv,
  exportBackupJson,
  exportProgressToCsv,
  exportProgressToExcel,
  parseBackupJson,
} from './lib/excelUtils';
import { isQuotaError, testConnection } from './lib/firebase';
import {
  applyHeadcountImport,
  bulkSetLessonAvailability,
  bulkUpdateTeamsFromPaste,
  deleteLesson,
  deleteTeam,
  dismissRevalidationNotice,
  ensureInitialSeed,
  restoreFromBackup,
  saveLesson,
  saveTeam,
  subscribeToDashboardData,
  toggleLessonAvailability,
  updateTeamInlineCounts,
  updateTeamProgress,
} from './lib/firestoreService';
import { computeDashboardMetrics } from './lib/metrics';
import type {
  ActiveTab,
  Division,
  ImportLog,
  LessonRecord,
  ProgramSettings,
  TeamRecord,
} from './types/dashboard';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

function DashboardApp() {
  const [settings, setSettings] = useState<ProgramSettings | null>(null);
  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [lessons, setLessons] = useState<LessonRecord[]>([]);
  const [importLogs, setImportLogs] = useState<ImportLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [busyLessonId, setBusyLessonId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Modals
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamRecord | null>(null);
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<LessonRecord | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [clipboardModalOpen, setClipboardModalOpen] = useState(false);
  const [clipboardMode, setClipboardMode] = useState<'copy' | 'paste'>('copy');

  const [toast, setToast] = useState<ToastState | null>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const seedAttemptedRef = useRef(false);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 3600);
  }, []);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [exportMenuOpen]);

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;
    let receivedSettings = false;
    let receivedTeams = false;
    let receivedLessons = false;

    const finishLoadCheck = () => {
      if (mounted && receivedSettings && receivedTeams && receivedLessons) {
        setLoading(false);
      }
    };

    const boot = async () => {
      const conn = await testConnection();
      if (!mounted) return;
      if (conn.offline) {
        setLoadError(conn.message || 'Unable to connect to Firestore.');
        setLoading(false);
        return;
      }

      if (!seedAttemptedRef.current) {
        seedAttemptedRef.current = true;
        try {
          await ensureInitialSeed();
        } catch (err) {
          if (!mounted) return;
          if (isQuotaError(err)) {
            setLoadError(
              'Daily Firestore free-tier quota exceeded. Quota resets at midnight Pacific.'
            );
          } else {
            setLoadError('Could not initialize the cloud database. Please refresh and try again.');
          }
          setLoading(false);
          return;
        }
      }

      if (!mounted) return;

      unsubscribe = subscribeToDashboardData({
        onSettings: (data) => {
          if (!mounted) return;
          setSettings(data || buildDefaultSettings());
          receivedSettings = true;
          finishLoadCheck();
        },
        onTeams: (rows) => {
          if (!mounted) return;
          setTeams(rows);
          receivedTeams = true;
          finishLoadCheck();
        },
        onLessons: (rows) => {
          if (!mounted) return;
          setLessons(rows);
          receivedLessons = true;
          finishLoadCheck();
        },
        onImportLogs: (logs) => {
          if (!mounted) return;
          setImportLogs(logs);
        },
        onError: (err) => {
          if (!mounted) return;
          if (isQuotaError(err)) {
            setLoadError(
              'Daily Firestore free-tier quota exceeded. Quota resets at midnight Pacific.'
            );
          } else {
            setLoadError('Real-time sync encountered a permission or network error.');
          }
          setLoading(false);
        },
      });
    };

    void boot();

    return () => {
      mounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const effectiveSettings = useMemo(() => settings || buildDefaultSettings(), [settings]);
  const metrics = useMemo(() => computeDashboardMetrics(teams, lessons), [teams, lessons]);

  const existingModules = useMemo(() => {
    const set = new Set<string>(['Basics', 'Applications', 'Advanced']);
    for (const l of lessons) set.add(l.module);
    return Array.from(set);
  }, [lessons]);

  const nextTeamOrder = useMemo(
    () => teams.reduce((max, t) => Math.max(max, t.sortOrder), 0) + 1,
    [teams]
  );

  const nextLessonOrder = useMemo(
    () => lessons.reduce((max, l) => Math.max(max, l.sortOrder), 0) + 1,
    [lessons]
  );

  // Handlers
  const openEditTeam = (team: TeamRecord) => {
    setEditingTeam(team);
    setTeamModalOpen(true);
  };

  const openEditLesson = (lesson: LessonRecord) => {
    setEditingLesson(lesson);
    setLessonModalOpen(true);
  };

  const openAddLesson = () => {
    setEditingLesson(null);
    setLessonModalOpen(true);
  };

  const handleSaveTeamProgress = async (
    team: TeamRecord,
    completedCount: number,
    reported: boolean,
    notes: string
  ) => {
    await updateTeamProgress(team, completedCount, reported, notes);
    showToast(`Updated ${team.name} (${completedCount} / ${team.headcount}).`);
  };

  const handleInlineUpdate = async (
    team: TeamRecord,
    headcount: number,
    completedCount: number
  ) => {
    try {
      await updateTeamInlineCounts(team, headcount, completedCount);
      showToast(`Saved ${team.name} (${completedCount} / ${headcount}).`);
    } catch {
      showToast(`Failed to update ${team.name}.`, 'error');
    }
  };

  const handleSaveTeamFull = async (input: {
    id?: string;
    name: string;
    division: Division;
    group: string;
    headcount: number;
    completedCount: number;
    reported: boolean;
    notes: string;
    sortOrder: number;
  }) => {
    await saveTeam(input);
    showToast(input.id ? `Saved changes for ${input.name}.` : `Added team ${input.name}.`);
  };

  const handleDeleteTeam = async (teamId: string) => {
    const target = teams.find((t) => t.id === teamId);
    await deleteTeam(teamId);
    showToast(`Removed ${target?.name || 'team'}.`);
  };

  const handleToggleLesson = async (lesson: LessonRecord, nextValue: boolean) => {
    setBusyLessonId(lesson.id);
    try {
      await toggleLessonAvailability(lesson, nextValue, effectiveSettings);
      showToast(
        `${formatLessonCode(lesson.code)} marked as ${nextValue ? 'Available' : 'Coming soon'}.`
      );
    } catch {
      showToast(`Failed to update ${formatLessonCode(lesson.code)}.`, 'error');
    } finally {
      setBusyLessonId(null);
    }
  };

  const handleMarkAllAvailable = async () => {
    try {
      await bulkSetLessonAvailability(lessons, () => true, effectiveSettings);
      showToast('All 30 lessons marked Available. Review team completion counts.');
    } catch {
      showToast('Failed to update lessons.', 'error');
    }
  };

  const handleResetToDefaultNine = async () => {
    try {
      await bulkSetLessonAvailability(lessons, (_, idx) => idx < 9, effectiveSettings);
      showToast('Reset to EP 01–09 Available and EP 10–30 Coming soon.');
    } catch {
      showToast('Failed to reset lessons.', 'error');
    }
  };

  const handleSaveLesson = async (
    input: {
      id?: string;
      code: string;
      title: string;
      module: string;
      durationMinutes: number;
      available: boolean;
      description: string;
      sortOrder: number;
    },
    availabilityChanged: boolean
  ) => {
    await saveLesson(input, availabilityChanged, effectiveSettings);
    showToast(
      input.id
        ? `Updated ${formatLessonCode(input.code)}.`
        : `Added ${formatLessonCode(input.code)} to catalog.`
    );
  };

  const handleDeleteLesson = async (lesson: LessonRecord) => {
    await deleteLesson(lesson, effectiveSettings);
    showToast(`Deleted ${formatLessonCode(lesson.code)}.`);
  };

  const handleDismissRevalidation = async () => {
    try {
      await dismissRevalidationNotice(effectiveSettings);
      showToast('Completion counts marked as reviewed.');
    } catch {
      showToast('Could not update review state.', 'error');
    }
  };

  const handleApplyImport = async (params: {
    fileName: string;
    totalRows: number;
    eligibleRows: number;
    totalHeadcount: number;
    updates: Array<{ team: TeamRecord; newHeadcount: number }>;
    newTeams: Array<{
      name: string;
      division: Division;
      group: string;
      headcount: number;
      sortOrder: number;
    }>;
  }) => {
    await applyHeadcountImport({
      ...params,
      settings: effectiveSettings,
    });
    showToast(
      `Imported ${params.fileName} (${params.updates.length} updated, ${params.newTeams.length} added).`
    );
  };

  const handleCopyTsv = async () => {
    const tsv = buildClipboardTsv(teams);
    try {
      await navigator.clipboard.writeText(tsv);
      showToast(`Copied ${teams.length} teams. Paste into Excel cell A1.`);
    } catch {
      setClipboardMode('copy');
      setClipboardModalOpen(true);
    }
  };

  const handleOpenPasteTsv = () => {
    setClipboardMode('paste');
    setClipboardModalOpen(true);
  };

  const handleApplyPaste = async (
    changes: Array<{ team: TeamRecord; newHeadcount: number; newCompletedCount: number }>,
    skippedMissing: number
  ) => {
    await bulkUpdateTeamsFromPaste(changes);
    showToast(`Updated ${changes.length} teams; skipped ${skippedMissing} unmatched rows.`);
  };

  const handleBackupJson = () => {
    exportBackupJson(teams, lessons, effectiveSettings.revalidationPending);
    showToast('JSON backup downloaded (compatible with original HTML v4).');
  };

  const handleRestoreJsonFile = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseBackupJson(raw);
      await restoreFromBackup({
        existingTeams: teams,
        existingLessons: lessons,
        backupTeams: parsed.teams,
        lessonFlags: parsed.lessonFlags,
        needsRecheck: parsed.needsRecheck,
        settings: effectiveSettings,
      });
      showToast(`Restored ${parsed.teams.length} teams and 30 lessons from backup.`);
    } catch (err) {
      showToast(err instanceof Error ? `Restore failed: ${err.message}` : 'Restore failed.', 'error');
    }
  };

  const handleExportCsv = () => {
    exportProgressToCsv(teams);
    showToast('CSV progress report downloaded.');
  };

  const handleExportExcel = () => {
    setExportMenuOpen(false);
    exportProgressToExcel({
      settings: effectiveSettings,
      metrics,
      teams,
      lessons,
      importLogs,
    });
    showToast('Excel progress report downloaded.');
  };

  const handleExportPdf = () => {
    setExportMenuOpen(false);
    window.print();
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      {/* Header matching original HTML gradient (#970034 -> #d82e67 -> #6542b9) */}
      <header
        className="no-print text-white"
        style={{ background: 'linear-gradient(110deg, #970034, #d82e67 58%, #6542b9)' }}
      >
        <div className="max-w-[1380px] mx-auto px-5 sm:px-6 py-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-[26px] sm:text-[27px] font-bold tracking-tight leading-tight text-white">
                {effectiveSettings.title}
              </h1>
              <p className="mt-1.5 text-[14px] font-normal text-white/90">
                {effectiveSettings.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import HC Excel
              </button>

              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                >
                  Export
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-lg bg-white border border-slate-200 shadow-lg py-1 z-40">
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-teal-600" />
                      Export Excel (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        handleExportCsv();
                      }}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                      Export CSV (.csv)
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPdf}
                      className="w-full flex items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="w-4 h-4 text-indigo-600" />
                      Print / Save as PDF
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <nav className="mt-5 flex items-center gap-6 border-t border-white/15 pt-3 text-[13px] font-medium">
            {([
              { id: 'overview', label: 'Overview' },
              { id: 'teams', label: `Teams (${teams.length})` },
              { id: 'catalog', label: `Course Catalog (${metrics.availableLessons}/${metrics.totalLessons})` },
            ] as const).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-1 transition-colors cursor-pointer whitespace-nowrap border-b-2 tabular-nums ${
                    active
                      ? 'text-white border-white font-semibold'
                      : 'text-white/80 border-transparent hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="no-print flex-1 max-w-[1380px] w-full mx-auto px-5 sm:px-6 py-6">
        {loadError && (
          <div className="mb-5 flex items-start gap-3 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{loadError}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-5 animate-pulse">
            <div className="h-16 rounded-xl bg-amber-100/70 border border-amber-200/60" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-2xl bg-white border border-slate-200" />
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-72 rounded-2xl bg-white border border-slate-200" />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {activeTab === 'overview' && (
              <>
                <OverviewSection
                  settings={effectiveSettings}
                  metrics={metrics}
                  onDismissRevalidation={handleDismissRevalidation}
                  onOpenCatalog={() => setActiveTab('catalog')}
                  onOpenTeams={() => setActiveTab('teams')}
                  onEditTeam={openEditTeam}
                />
                <TeamsSection
                  teams={teams}
                  onEditTeam={openEditTeam}
                  onInlineUpdate={handleInlineUpdate}
                  onDeleteTeam={handleDeleteTeam}
                  onQuickAddTeam={handleSaveTeamFull}
                  onOpenImportExcel={() => setImportModalOpen(true)}
                  onExportCsv={handleExportCsv}
                  onOpenCopyTsv={handleCopyTsv}
                  onOpenPasteTsv={handleOpenPasteTsv}
                  onBackupJson={handleBackupJson}
                  onRestoreJsonFile={handleRestoreJsonFile}
                  onNotifyError={(msg) => showToast(msg, 'error')}
                />
                <CatalogSection
                  lessons={lessons}
                  busyLessonId={busyLessonId}
                  revalidationPending={effectiveSettings.revalidationPending}
                  onToggleAvailable={handleToggleLesson}
                  onMarkAllAvailable={handleMarkAllAvailable}
                  onResetToDefaultNine={handleResetToDefaultNine}
                  onEditLesson={openEditLesson}
                  onAddLesson={openAddLesson}
                />
              </>
            )}

            {activeTab === 'teams' && (
              <TeamsSection
                teams={teams}
                onEditTeam={openEditTeam}
                onInlineUpdate={handleInlineUpdate}
                onDeleteTeam={handleDeleteTeam}
                onQuickAddTeam={handleSaveTeamFull}
                onOpenImportExcel={() => setImportModalOpen(true)}
                onExportCsv={handleExportCsv}
                onOpenCopyTsv={handleCopyTsv}
                onOpenPasteTsv={handleOpenPasteTsv}
                onBackupJson={handleBackupJson}
                onRestoreJsonFile={handleRestoreJsonFile}
                onNotifyError={(msg) => showToast(msg, 'error')}
              />
            )}

            {activeTab === 'catalog' && (
              <CatalogSection
                lessons={lessons}
                busyLessonId={busyLessonId}
                revalidationPending={effectiveSettings.revalidationPending}
                onToggleAvailable={handleToggleLesson}
                onMarkAllAvailable={handleMarkAllAvailable}
                onResetToDefaultNine={handleResetToDefaultNine}
                onEditLesson={openEditLesson}
                onAddLesson={openAddLesson}
              />
            )}
          </div>
        )}
      </main>

      <footer className="no-print max-w-[1380px] w-full mx-auto px-5 sm:px-6 py-5 text-[12px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
        <span>
          Data source: {effectiveSettings.sourceFileName || 'HC User NOV.xlsx'}. No employee-level personal information
          is stored in this dashboard.
        </span>
        {effectiveSettings.lastImportAt && (
          <span className="tabular-nums">
            Last HC import: {new Date(effectiveSettings.lastImportAt).toLocaleString('en-GB')}
          </span>
        )}
      </footer>

      <PrintReport
        settings={effectiveSettings}
        metrics={metrics}
        teams={teams}
        lessons={lessons}
      />

      <TeamEditModal
        isOpen={teamModalOpen}
        team={editingTeam}
        defaultSortOrder={nextTeamOrder}
        onClose={() => setTeamModalOpen(false)}
        onSaveProgress={handleSaveTeamProgress}
        onSaveFull={handleSaveTeamFull}
        onDelete={handleDeleteTeam}
      />

      <LessonEditModal
        isOpen={lessonModalOpen}
        lesson={editingLesson}
        defaultSortOrder={nextLessonOrder}
        existingModules={existingModules}
        onClose={() => setLessonModalOpen(false)}
        onSave={handleSaveLesson}
        onDelete={handleDeleteLesson}
      />

      <ImportExcelModal
        isOpen={importModalOpen}
        teams={teams}
        importLogs={importLogs}
        onClose={() => setImportModalOpen(false)}
        onApplyImport={handleApplyImport}
      />

      <ClipboardExcelModal
        isOpen={clipboardModalOpen}
        mode={clipboardMode}
        teams={teams}
        onClose={() => setClipboardModalOpen(false)}
        onApplyPaste={handleApplyPaste}
      />

      {toast && (
        <div
          className={`no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg shadow-lg text-xs font-medium border ${
            toast.tone === 'error'
              ? 'bg-rose-950 text-white border-rose-800'
              : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
