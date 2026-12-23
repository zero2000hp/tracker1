import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, X } from 'lucide-react';
import { formatLessonCode } from '../data/seedData';
import type { LessonRecord } from '../types/dashboard';

interface CatalogSectionProps {
  lessons: LessonRecord[];
  busyLessonId: string | null;
  revalidationPending: boolean;
  onToggleAvailable: (lesson: LessonRecord, nextValue: boolean) => void;
  onMarkAllAvailable: () => void;
  onResetToDefaultNine: () => void;
  onEditLesson: (lesson: LessonRecord) => void;
  onAddLesson: () => void;
}

export function CatalogSection({
  lessons,
  busyLessonId,
  revalidationPending,
  onToggleAvailable,
  onMarkAllAvailable,
  onResetToDefaultNine,
  onEditLesson,
  onAddLesson,
}: CatalogSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'AVAILABLE' | 'UNAVAILABLE'>('ALL');
  const [confirmAction, setConfirmAction] = useState<'all' | 'reset' | null>(null);

  const availableCount = useMemo(() => lessons.filter((l) => l.available).length, [lessons]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return lessons
      .filter((l) => {
        if (availabilityFilter === 'AVAILABLE' && !l.available) return false;
        if (availabilityFilter === 'UNAVAILABLE' && l.available) return false;
        if (q) {
          const hay = `${formatLessonCode(l.code)} ${l.title} ${l.module}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [lessons, searchQuery, availabilityFilter]);

  const groupedSections = useMemo(() => {
    const order = ['Basics', 'Applications', 'Advanced'];
    const buckets = new Map<string, LessonRecord[]>();
    for (const lesson of filteredLessons) {
      const key = lesson.module || 'Basics';
      const arr = buckets.get(key) || [];
      arr.push(lesson);
      buckets.set(key, arr);
    }
    const keys = Array.from(buckets.keys()).sort((a, b) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    return keys.map((section) => ({ section, items: buckets.get(section) || [] }));
  }, [filteredLessons]);

  return (
    <section className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] overflow-hidden">
      <div className="px-5 pt-5 pb-4 border-b border-[#E4E8F2] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-[#202B41]">
              Course Catalog · {lessons.length} Lessons
            </h2>
            <p className="mt-0.5 text-[12px] text-[#64748B] tabular-nums">
              <span className="font-semibold text-[#127844]">
                {availableCount} Available
                {revalidationPending ? ' · Counts need review' : ''}
              </span>{' '}
              · Changing availability changes the training requirement
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            {confirmAction === 'all' ? (
              <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                <span className="text-xs text-amber-900">Mark all 30 Available?</span>
                <button
                  type="button"
                  onClick={() => {
                    onMarkAllAvailable();
                    setConfirmAction(null);
                  }}
                  className="px-2 py-1 rounded bg-[#A50034] text-white text-[11px] font-medium cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-2 py-1 rounded border border-slate-300 bg-white text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : confirmAction === 'reset' ? (
              <div className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                <span className="text-xs text-amber-900">Reset to EP 01–09?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetToDefaultNine();
                    setConfirmAction(null);
                  }}
                  className="px-2 py-1 rounded bg-[#A50034] text-white text-[11px] font-medium cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="px-2 py-1 rounded border border-slate-300 bg-white text-[11px] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmAction('all')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Mark All Available
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('reset')}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#202B41] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Reset to EP 01–09
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onAddLesson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ED9A18] text-xs font-medium text-white hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Lesson
            </button>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search EP code, title, or section..."
              className="w-full pl-9 pr-8 py-1.5 text-[13px] rounded-lg border border-slate-300 bg-white text-[#202B41] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-violet-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
            {([
              { key: 'ALL', label: `All (${lessons.length})` },
              { key: 'AVAILABLE', label: `Available (${availableCount})` },
              { key: 'UNAVAILABLE', label: `Coming soon (${lessons.length - availableCount})` },
            ] as const).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setAvailabilityFilter(opt.key)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  availabilityFilter === opt.key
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

      <div className="px-5 py-3 max-h-[560px] overflow-y-auto space-y-3">
        {groupedSections.map(({ section, items }) => (
          <div key={section}>
            <div className="font-bold text-[13px] text-[#202B41] bg-[#F2F5FA] px-3 py-2 rounded-lg mb-1">
              {section}
            </div>
            <div className="divide-y divide-[#E9EDF3]">
              {items.map((lesson) => {
                const isBusy = busyLessonId === lesson.id;
                const displayCode = formatLessonCode(lesson.code);
                return (
                  <div
                    key={lesson.id}
                    className={`grid grid-cols-[64px_minmax(0,1fr)_130px_auto] gap-3 items-center py-2.5 px-1 text-[12.5px] ${
                      isBusy ? 'opacity-60' : ''
                    }`}
                  >
                    <b className="font-mono text-[#202B41] whitespace-nowrap">{displayCode}</b>
                    <span className="text-[#202B41]">{lesson.title}</span>
                    <select
                      disabled={isBusy}
                      value={lesson.available ? '1' : '0'}
                      aria-label={`Availability of ${displayCode}`}
                      onChange={(e) => onToggleAvailable(lesson, e.target.value === '1')}
                      className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-400 ${
                        lesson.available
                          ? 'bg-[#E8F7ED] border-emerald-200 text-[#127844]'
                          : 'bg-[#F1F2F6] border-slate-200 text-[#667085]'
                      }`}
                    >
                      <option value="1">Available</option>
                      <option value="0">Coming soon</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onEditLesson(lesson)}
                      className="no-print inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                      aria-label={`Edit ${displayCode}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {groupedSections.length === 0 && (
          <div className="py-10 text-center text-sm text-[#64748B]">
            No lessons match your filter.
          </div>
        )}
      </div>

      <p className="px-5 py-3 text-[12px] text-[#64748B] border-t border-[#E8ECF3]">
        Changing availability changes the training requirement. Re-enter fully trained employee counts for the new set
        of Available lessons.
      </p>
    </section>
  );
}
