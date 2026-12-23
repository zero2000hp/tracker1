import { useMemo, useRef, useState } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Download,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatPct,
  getDivisionFromGroup,
  getTeamRate,
  getTeamStatus,
  PARENT_GROUPS,
  SCHEMA_LIMITS,
  shortTeamName,
  type Division,
  type TeamRecord,
  type TeamStatus,
} from '../types/dashboard';

interface TeamsSectionProps {
  teams: TeamRecord[];
  onEditTeam: (team: TeamRecord) => void;
  onInlineUpdate: (team: TeamRecord, headcount: number, completedCount: number) => Promise<void>;
  onDeleteTeam: (teamId: string) => Promise<void>;
  onQuickAddTeam: (input: {
    name: string;
    division: Division;
    group: string;
    headcount: number;
    completedCount: number;
    reported: boolean;
    notes: string;
    sortOrder: number;
  }) => Promise<void>;
  onOpenImportExcel: () => void;
  onExportCsv: () => void;
  onOpenCopyTsv: () => void;
  onOpenPasteTsv: () => void;
  onBackupJson: () => void;
  onRestoreJsonFile: (file: File) => void;
  onNotifyError: (msg: string) => void;
}

export function TeamsSection({
  teams,
  onEditTeam,
  onInlineUpdate,
  onDeleteTeam,
  onQuickAddTeam,
  onOpenImportExcel,
  onExportCsv,
  onOpenCopyTsv,
  onOpenPasteTsv,
  onBackupJson,
  onRestoreJsonFile,
  onNotifyError,
}: TeamsSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [divisionFilter, setDivisionFilter] = useState<'ALL' | Division>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TeamStatus>('ALL');
  const [draftValues, setDraftValues] = useState<Record<string, { hc?: string; done?: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Team Management inline add form matching original HTML
  const [newGroup, setNewGroup] = useState<string>(PARENT_GROUPS[0]);
  const [newName, setNewName] = useState('');
  const [newHC, setNewHC] = useState('');
  const [adding, setAdding] = useState(false);

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const newNameInputRef = useRef<HTMLInputElement>(null);

  const filteredTeams = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return teams
      .filter((u) => {
        if (divisionFilter !== 'ALL' && u.division !== divisionFilter) return false;
        if (statusFilter !== 'ALL' && getTeamStatus(u) !== statusFilter) return false;
        if (q) {
          const hay = `${u.name} ${u.group} ${u.division} ${u.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.division !== b.division) return a.division === 'Common' ? -1 : 1;
        return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
      });
  }, [teams, searchQuery, divisionFilter, statusFilter]);

  const divisionCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const u of filteredTeams) {
      map[u.division] = (map[u.division] || 0) + 1;
    }
    return map;
  }, [filteredTeams]);

  const statusCounts = useMemo(() => {
    let complete = 0;
    let inProgress = 0;
    let pending = 0;
    for (const u of teams) {
      const s = getTeamStatus(u);
      if (s === 'complete') complete += 1;
      else if (s === 'in_progress') inProgress += 1;
      else pending += 1;
    }
    return { complete, inProgress, pending };
  }, [teams]);

  const clearDraft = (teamId: string, field: 'hc' | 'done') => {
    setDraftValues((prev) => {
      const curr = prev[teamId];
      if (!curr) return prev;
      const next = { ...curr };
      delete next[field];
      if (Object.keys(next).length === 0) {
        const clone = { ...prev };
        delete clone[teamId];
        return clone;
      }
      return { ...prev, [teamId]: next };
    });
  };

  const commitInlineField = async (team: TeamRecord, field: 'hc' | 'done', rawValue: string) => {
    const trimmed = rawValue.trim();
    clearDraft(team.id, field);
    if (!/^\d+$/.test(trimmed)) {
      onNotifyError('Enter a valid non-negative whole number.');
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > SCHEMA_LIMITS.HEADCOUNT_MAX) {
      onNotifyError(`Enter a valid whole number between 0 and ${SCHEMA_LIMITS.HEADCOUNT_MAX}.`);
      return;
    }

    if (field === 'done') {
      if (parsed > team.headcount) {
        onNotifyError('Fully trained employees cannot exceed headcount.');
        return;
      }
      if (parsed === team.completedCount) return;
      setBusyId(team.id);
      try {
        await onInlineUpdate(team, team.headcount, parsed);
      } finally {
        setBusyId(null);
      }
    } else {
      if (parsed < team.completedCount) {
        onNotifyError('Headcount cannot be below the fully trained count.');
        return;
      }
      if (parsed === team.headcount) return;
      setBusyId(team.id);
      try {
        await onInlineUpdate(team, parsed, team.completedCount);
      } finally {
        setBusyId(null);
      }
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const hcStr = newHC.trim();
    if (!name || !/^\d+$/.test(hcStr) || !Number.isSafeInteger(Number(hcStr)) || Number(hcStr) < 0) {
      onNotifyError('Enter a team name and valid headcount.');
      return;
    }
    if (teams.some((u) => u.group === newGroup && u.name.toLowerCase() === name.toLowerCase())) {
      onNotifyError('Team already exists in this organization.');
      return;
    }

    setAdding(true);
    try {
      const maxOrder = teams.reduce((m, t) => Math.max(m, t.sortOrder), 0);
      await onQuickAddTeam({
        name,
        group: newGroup,
        division: getDivisionFromGroup(newGroup),
        headcount: Number(hcStr),
        completedCount: 0,
        reported: false,
        notes: '',
        sortOrder: maxOrder + 1,
      });
      setNewName('');
      setNewHC('');
    } finally {
      setAdding(false);
    }
  };

  let lastDivisionShown = '';

  return (
    <div className="space-y-5">
      <section className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] overflow-hidden">
        <div className="px-5 pt-5 pb-4 border-b border-[#E4E8F2] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-bold text-[#202B41]">Team / Part Progress</h2>
              <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
                Showing {filteredTeams.length} of {teams.length} teams · Inline edits sync immediately to the cloud
              </p>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => newNameInputRef.current?.focus()}
                className="px-3 py-1.5 rounded-lg bg-[#A50034] text-white text-xs font-medium hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
              >
                + Add Team
              </button>
              <button
                type="button"
                onClick={onExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={onOpenCopyTsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ClipboardCopy className="w-3.5 h-3.5" />
                Copy Progress to Clipboard
              </button>
              <button
                type="button"
                onClick={onOpenPasteTsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste Updated Excel Data
              </button>
              <button
                type="button"
                onClick={onBackupJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Back Up JSON
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onRestoreJsonFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore JSON
              </button>
              <button
                type="button"
                onClick={onOpenImportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Import HC Excel
              </button>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search team / part"
              aria-label="Search team"
              className="px-3 py-1.5 text-[13px] rounded-lg border border-slate-300 bg-white text-[#202B41] w-56 focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
            <select
              value={divisionFilter}
              onChange={(e) => setDivisionFilter(e.target.value as 'ALL' | Division)}
              aria-label="Filter division"
              className="px-3 py-1.5 text-[13px] rounded-lg border border-slate-300 bg-white text-[#202B41] focus:outline-none focus:ring-2 focus:ring-violet-400"
            >
              <option value="ALL">All divisions</option>
              <option value="IVI">IVI</option>
              <option value="Common">Common</option>
            </select>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto">
              {([
                { key: 'ALL', label: `All (${teams.length})` },
                { key: 'complete', label: `Complete (${statusCounts.complete})` },
                { key: 'in_progress', label: `In Progress (${statusCounts.inProgress})` },
                { key: 'pending', label: `Pending (${statusCounts.pending})` },
              ] as const).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                    statusFilter === opt.key
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-auto max-h-[560px]">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="sticky top-0 z-10 bg-[#F8F9FC] border-b border-[#E8ECF3]">
              <tr>
                <th className="py-2.5 px-3 font-semibold text-[#202B41]">Division</th>
                <th className="py-2.5 px-3 font-semibold text-[#202B41] min-w-[260px]">Team / Part</th>
                <th className="py-2.5 px-3 font-semibold text-[#202B41]">Headcount</th>
                <th className="py-2.5 px-3 font-semibold text-[#202B41]">Fully trained</th>
                <th className="py-2.5 px-3 font-semibold text-[#202B41]">Remaining / unreported</th>
                <th className="py-2.5 px-3 font-semibold text-[#202B41] min-w-[130px]">Completion rate</th>
                <th className="py-2.5 px-3 font-semibold text-[#202B41] whitespace-nowrap">Last updated</th>
                <th className="no-print py-2.5 px-3 font-semibold text-[#202B41]">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredTeams.map((team) => {
                const showDivisionCell = team.division !== lastDivisionShown;
                if (showDivisionCell) {
                  lastDivisionShown = team.division;
                }
                const rate = getTeamRate(team);
                const draft = draftValues[team.id] || {};
                const hcValue = draft.hc !== undefined ? draft.hc : String(team.headcount);
                const doneValue = draft.done !== undefined ? draft.done : String(team.completedCount);
                const isBusy = busyId === team.id;

                const barColor = rate >= 80 ? '#10B981' : rate >= 40 ? '#F59E0B' : '#EC4899';

                return (
                  <tr
                    key={team.id}
                    className={`border-b border-[#E8ECF3] hover:bg-slate-50/70 transition-colors ${
                      isBusy ? 'opacity-60' : ''
                    }`}
                  >
                    {showDivisionCell && (
                      <td
                        rowSpan={divisionCounts[team.division]}
                        className="px-3 py-2 font-bold text-[#202B41] align-middle border-r-2 border-[#E4E8F2] whitespace-nowrap"
                        style={{
                          backgroundColor: team.division === 'Common' ? '#FFF2E5' : '#EEF2FF',
                        }}
                      >
                        {team.division}
                      </td>
                    )}
                    <td className="py-2 px-3 text-[#202B41]">
                      <div className="font-medium">{team.name}</div>
                      {team.notes && (
                        <div className="text-[11px] text-[#64748B] truncate max-w-[260px]">
                          {team.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        aria-label={`Headcount ${team.name}`}
                        value={hcValue}
                        onChange={(e) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [team.id]: { ...prev[team.id], hc: e.target.value },
                          }))
                        }
                        onBlur={(e) => {
                          if (e.target.value !== String(team.headcount)) {
                            void commitInlineField(team, 'hc', e.target.value);
                          } else {
                            clearDraft(team.id, 'hc');
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            clearDraft(team.id, 'hc');
                          }
                        }}
                        className="w-[82px] px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-[12.5px] tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-400"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        type="number"
                        min={0}
                        max={team.headcount}
                        step={1}
                        aria-label={`Fully trained ${team.name}`}
                        value={doneValue}
                        onChange={(e) =>
                          setDraftValues((prev) => ({
                            ...prev,
                            [team.id]: { ...prev[team.id], done: e.target.value },
                          }))
                        }
                        onBlur={(e) => {
                          if (e.target.value !== String(team.completedCount)) {
                            void commitInlineField(team, 'done', e.target.value);
                          } else {
                            clearDraft(team.id, 'done');
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            clearDraft(team.id, 'done');
                          }
                        }}
                        className="w-[82px] px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-[12.5px] tabular-nums focus:outline-none focus:ring-2 focus:ring-violet-400"
                      />
                    </td>
                    <td className="py-2 px-3 font-mono text-[12.5px] text-[#202B41] tabular-nums">
                      {Math.max(0, team.headcount - team.completedCount)}
                    </td>
                    <td className="py-2 px-3">
                      <div className="h-[10px] w-full min-w-[70px] rounded-full bg-[#E9EDF5] overflow-hidden mb-1">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${rate}%`, backgroundColor: barColor }}
                        />
                      </div>
                      <b className="text-[12px] text-[#202B41] tabular-nums">{formatPct(rate)}</b>
                    </td>
                    <td className="py-2 px-3 text-[12px] text-[#64748B] whitespace-nowrap">
                      {team.reported ? new Date(team.updatedAt).toLocaleString('en-GB') : 'Not reported'}
                    </td>
                    <td className="no-print py-2 px-3 whitespace-nowrap">
                      {confirmDeleteId === team.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteTeam(team.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-medium cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded border border-slate-300 text-[11px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditTeam(team)}
                            title="Edit notes & details"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[12px] text-[#202B41] hover:bg-slate-50 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(team.id)}
                            title="Delete team"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-[12px] text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredTeams.length === 0 && (
          <div className="px-5 py-10 text-center text-sm text-[#64748B]">
            No teams match your current filters.
          </div>
        )}

        <p className="px-5 py-3 text-[12px] text-[#64748B] border-t border-[#E8ECF3]">
          Enter the number of employees who completed ALL currently Available lessons. Completion count must not exceed
          headcount. A zero before any report is entered means “not yet reported,” not confirmed failure.
        </p>
      </section>

      {/* Team Management quick-add card matching original HTML */}
      <section className="no-print bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] p-5">
        <h2 className="text-[18px] font-bold text-[#202B41] mb-3.5">Team Management</h2>
        <form onSubmit={handleQuickAdd} className="flex flex-wrap items-center gap-2.5">
          <select
            value={newGroup}
            onChange={(e) => setNewGroup(e.target.value)}
            aria-label="Parent organization"
            className="px-3 py-2 text-[13px] rounded-lg border border-slate-300 bg-white text-[#202B41] focus:outline-none focus:ring-2 focus:ring-violet-400"
          >
            {PARENT_GROUPS.map((g) => (
              <option key={g} value={g}>
                {shortTeamName(g)}
              </option>
            ))}
          </select>
          <input
            ref={newNameInputRef}
            type="text"
            maxLength={SCHEMA_LIMITS.TEAM_NAME_MAX}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Team / Part name"
            aria-label="Team name"
            className="px-3 py-2 text-[13px] rounded-lg border border-slate-300 bg-white text-[#202B41] min-w-[210px] flex-1 max-w-xs focus:outline-none focus:ring-2 focus:ring-violet-400"
          />
          <input
            type="number"
            min={0}
            step={1}
            value={newHC}
            onChange={(e) => setNewHC(e.target.value)}
            placeholder="HC"
            aria-label="Headcount"
            className="w-[90px] px-3 py-2 text-[13px] font-mono tabular-nums rounded-lg border border-slate-300 bg-white text-[#202B41] focus:outline-none focus:ring-2 focus:ring-violet-400"
          />
          <button
            type="submit"
            disabled={adding}
            className="px-4 py-2 rounded-lg bg-[#A50034] text-white text-[13px] font-medium hover:brightness-95 transition-all cursor-pointer disabled:opacity-60"
          >
            {adding ? 'Adding...' : 'Add Team'}
          </button>
        </form>
        <p className="mt-3 text-[12px] text-[#64748B]">
          Data syncs automatically across devices in the cloud. Export a JSON backup regularly if you want an offline
          archive compatible with the original HTML file.
        </p>
      </section>
    </div>
  );
}
