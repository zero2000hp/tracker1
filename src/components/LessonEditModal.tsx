import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { SCHEMA_LIMITS, type LessonRecord } from '../types/dashboard';

interface LessonEditModalProps {
  isOpen: boolean;
  lesson: LessonRecord | null;
  defaultSortOrder: number;
  existingModules: string[];
  onClose: () => void;
  onSave: (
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
  ) => Promise<void>;
  onDelete: (lesson: LessonRecord) => Promise<void>;
}

export function LessonEditModal({
  isOpen,
  lesson,
  defaultSortOrder,
  existingModules,
  onClose,
  onSave,
  onDelete,
}: LessonEditModalProps) {
  const isNew = !lesson;
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(20);
  const [available, setAvailable] = useState(false);
  const [description, setDescription] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (lesson) {
      setCode(lesson.code);
      setTitle(lesson.title);
      setModuleName(lesson.module);
      setDurationMinutes(lesson.durationMinutes);
      setAvailable(lesson.available);
      setDescription(lesson.description);
    } else {
      setCode(`L${String(defaultSortOrder).padStart(2, '0')}`);
      setTitle('');
      setModuleName(existingModules[0] || 'Foundations');
      setDurationMinutes(20);
      setAvailable(false);
      setDescription('');
    }
    setConfirmDelete(false);
    setError(null);
    setSaving(false);
  }, [isOpen, lesson, defaultSortOrder, existingModules]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code.trim() || !SCHEMA_LIMITS.LESSON_CODE_PATTERN.test(code.trim())) {
      setError('Code may contain only letters, numbers, hyphens, underscores, or periods.');
      return;
    }
    if (!title.trim()) {
      setError('Lesson title is required.');
      return;
    }
    const dur = Number(durationMinutes);
    if (!Number.isFinite(dur) || dur < 0 || dur > SCHEMA_LIMITS.DURATION_MAX) {
      setError(`Duration must be between 0 and ${SCHEMA_LIMITS.DURATION_MAX} minutes.`);
      return;
    }

    const availabilityChanged = isNew ? available : lesson.available !== available;
    setSaving(true);
    try {
      await onSave(
        {
          id: lesson?.id,
          code: code.trim(),
          title: title.trim(),
          module: moduleName.trim() || 'General',
          durationMinutes: Math.round(dur),
          available,
          description: description.trim(),
          sortOrder: lesson?.sortOrder ?? defaultSortOrder,
        },
        availabilityChanged
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lesson.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!lesson) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(lesson);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete lesson.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-[15px] font-semibold text-slate-900">
            {isNew ? 'Add Lesson' : `Edit Lesson · ${lesson.code}`}
          </h3>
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Lesson Code</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.LESSON_CODE_MAX}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="L31"
                className="w-full px-3 py-2 text-[13px] font-mono rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Module / Track</label>
              <input
                type="text"
                list="catalog-modules-list"
                maxLength={SCHEMA_LIMITS.LESSON_MODULE_MAX}
                value={moduleName}
                onChange={(e) => setModuleName(e.target.value)}
                placeholder="Foundations"
                className="w-full px-3 py-2 text-[13px] rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
              />
              <datalist id="catalog-modules-list">
                {existingModules.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Lesson Title</label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.LESSON_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter lesson title"
              className="w-full px-3 py-2 text-[13px] rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Duration (minutes)</label>
              <input
                type="number"
                min={0}
                max={SCHEMA_LIMITS.DURATION_MAX}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-[13px] font-mono tabular-nums rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400"
              />
            </div>
            <label className="flex items-center gap-2.5 h-[38px] px-3 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span className="text-xs font-medium text-slate-800">Mark as Available</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              maxLength={SCHEMA_LIMITS.LESSON_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief summary of lesson objectives..."
              className="w-full px-3 py-2 text-[13px] rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 resize-none"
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
                className="px-4 py-2 rounded-lg bg-[#D97706] text-xs font-medium text-white hover:bg-[#B45309] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {saving ? 'Saving...' : isNew ? 'Add Lesson' : 'Save Lesson'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
