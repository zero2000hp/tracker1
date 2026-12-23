import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2, X } from 'lucide-react';
import {
  DIVISION_GROUPS,
  formatPct,
  SCHEMA_LIMITS,
  type Division,
  type TeamRecord,
} from '../types/dashboard';

interface TeamEditModalProps {
  isOpen: boolean;
  team: TeamRecord | null;
  defaultSortOrder: number;
  onClose: () => void;
  onSaveProgress: (team: TeamRecord, completedCount: number, reported: boolean, notes: string) => Promise<void>;
  onSaveFull: (input: {
    id?: string;
    name: string;
    division: Division;
    group: string;
    headcount: number;
    completedCount: number;
    reported: boolean;
    notes: string;
    sortOrder: number;
  }) => Promise<void>;
  onDelete: (teamId: string) => Promise<void>;
}

export function TeamEditModal({
  isOpen,
  team,
  defaultSortOrder,
  onClose,
  onSaveProgress,
  onSaveFull,
  onDelete,
}: TeamEditModalProps) {
  const isNew = !team;
  const [name, setName] = useState('');
  const [division, setDivision] = useState<Division>('IVI');
  const [group, setGroup] = useState('LGEVH IVI Division');
  const [headcount, setHeadcount] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [reported, setReported] = useState(true);
  const [notes, setNotes] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (team) {
      setName(team.name);
      setDivision(team.division);
      setGroup(team.group);
      setHeadcount(team.headcount);
      setCompletedCount(team.completedCount);
      setReported(team.reported);
      setNotes(team.notes);
      setShowDetails(false);
    } else {
      setName('');
      setDivision('IVI');
      setGroup('LGEVH IVI Division');
      setHeadcount(10);
      setCompletedCount(0);
      setReported(false);
      setNotes('');
      setShowDetails(true);
    }
    setConfirmDelete(false);
    setError(null);
    setSaving(false);
  }, [isOpen, team]);

  if (!isOpen) return null;

  const rate = headcount > 0 ? Math.min(100, (completedCount / headcount) * 100) : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedHeadcount = Number(headcount);
    const parsedCompleted = Number(completedCount);

    if (!Number.isFinite(parsedHeadcount) || parsedHeadcount < 0 || parsedHeadcount > SCHEMA_LIMITS.HEADCOUNT_MAX) {
      setError(`Headcount must be between 0 and ${SCHEMA_LIMITS.HEADCOUNT_MAX}.`);
      return;
    }
    if (!Number.isFinite(parsedCompleted) || parsedCompleted < 0) {
      setError('Fully trained count cannot be negative.');
      return;
    }
    if (parsedCompleted > parsedHeadcount) {
      setError('Fully trained count cannot exceed eligible headcount.');
      return;
    }
    if ((isNew || showDetails) && !name.trim()) {
      setError('Team name is required.');
      return;
    }

    setSaving(true);
    try {
      const effectiveReported = parsedCompleted > 0 ? true : reported;
      if (!isNew && team && !showDetails) {
        await onSaveProgress(team, Math.round(parsedCompleted), effectiveReported, notes);
      } else {
        await onSaveFull({
          id: team?.id,
          name: name.trim(),
          division,
          group: group.trim() || DIVISION_GROUPS[division][0],
          headcount: Math.round(parsedHeadcount),
          completedCount: Math.round(parsedCompleted),
          reported: effectiveReported,
          notes,
          sortOrder: team?.sortOrder ?? defaultSortOrder,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save team changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!team) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(team.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete team.');
    } finally {
      setSaving(false);
    }
  };

  const handleDivisionChange = (next: Division) => {
    setDivision(next);
    if (!DIVISION_GROUPS[next].includes(group)) {
      setGroup(DIVISION_GROUPS[next][0]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold text-slate-900 truncate">
              {isNew ? 'Add Tracked Team' : `Update · ${team.name}`}
            </h3>
            {!isNew && (
              <p className="text-[12px] text-slate-500">
                {team.division} · {team.group} · {team.headcount} eligible staff
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {!isNew && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600">Completion progress</span>
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
              >
                {showDetails ? 'Hide team details' : 'Edit team name / headcount'}
              </button>
            </div>
          )}

          {(isNew || showDetails) && (
            <div className="space-y-3 rounded-lg bg-slate-50 border border-slate-200 p-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Team Name</label>
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.TEAM_NAME_MAX}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. IVI PE Team"
                  className="w-full px-3 py-2 text-[13px] rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Division</label>
                  <select
                    value={division}
                    onChange={(e) => handleDivisionChange(e.target.value as Division)}
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                  >
                    <option value="IVI">IVI</option>
                    <option value="Common">Common</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Group</label>
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value)}
                    className="w-full px-2.5 py-2 text-[13px] rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                  >
                    {DIVISION_GROUPS[division].map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Eligible Headcount</label>
                  <input
                    type="number"
                    min={0}
                    max={SCHEMA_LIMITS.HEADCOUNT_MAX}
                    value={headcount}
                    onChange={(e) => {
                      const next = Math.max(0, Number(e.target.value) || 0);
                      setHeadcount(next);
                      if (completedCount > next) setCompletedCount(next);
                    }}
                    className="w-full px-3 py-2 text-[13px] font-mono tabular-nums rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Fully Trained Count Control */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">
                Fully trained employees (completed all available lessons)
              </label>
              <span className="text-xs font-semibold text-teal-700 tabular-nums">{formatPct(rate)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCompletedCount((c) => Math.max(0, c - 1))}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                aria-label="Decrease count"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={0}
                max={headcount}
                value={completedCount}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setCompletedCount(Number.isFinite(val) ? val : 0);
                  if (val > 0) setReported(true);
                }}
                className="flex-1 px-3 py-2 text-center font-mono text-[15px] font-semibold tabular-nums rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
              />
              <button
                type="button"
                onClick={() => {
                  setCompletedCount((c) => Math.min(headcount, c + 1));
                  setReported(true);
                }}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                aria-label="Increase count"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCompletedCount(headcount);
                  setReported(true);
                }}
                className="px-3 py-2 rounded-lg border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer whitespace-nowrap"
              >
                All ({headcount})
              </button>
            </div>
            <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#0D9488] rounded-full transition-all duration-200"
                style={{ width: `${rate}%` }}
              />
            </div>
          </div>

          {/* Reported vs Pending Toggle */}
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={reported}
              onChange={(e) => setReported(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <span className="text-[12.5px] text-slate-700 leading-snug">
              Mark team result as <span className="font-semibold">reported</span>. Uncheck if this team has not yet
              submitted a result (displays as <span className="font-semibold text-amber-700">Pending</span>).
            </span>
          </label>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Coordinator Notes</label>
            <textarea
              rows={2}
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional follow-up note or scheduled completion date..."
              className="w-full px-3 py-2 text-[13px] rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 resize-none"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div>
              {!isNew && !confirmDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
              {!isNew && confirmDelete && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleDelete}
                    className="px-2.5 py-1.5 rounded-md bg-rose-600 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-[#A50034] text-xs font-medium text-white hover:bg-[#8C002C] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : isNew ? 'Add Team' : 'Save Update'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
