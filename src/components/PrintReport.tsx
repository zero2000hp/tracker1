import type {
  DashboardMetrics,
  LessonRecord,
  ProgramSettings,
  TeamRecord,
} from '../types/dashboard';
import { formatPct, getTeamRate, getTeamStatus } from '../types/dashboard';

interface PrintReportProps {
  settings: ProgramSettings;
  metrics: DashboardMetrics;
  teams: TeamRecord[];
  lessons: LessonRecord[];
}

export function PrintReport({ settings, metrics, teams, lessons }: PrintReportProps) {
  const availableLessons = lessons.filter((l) => l.available);

  return (
    <div className="print-only text-slate-900">
      <div className="header-gradient text-white px-6 py-4 rounded-lg mb-4">
        <h1 className="text-xl font-bold">{settings.title}</h1>
        <p className="text-xs text-white/90 mt-0.5">
          {settings.subtitle} · Report generated {new Date().toLocaleString()}
        </p>
      </div>

      <div className="rounded-lg bg-[#FFFBEB] border border-[#F3D58D] px-4 py-2.5 text-[10.5px] leading-snug text-[#3F3A26] mb-4">
        {settings.formulaNote}
      </div>

      <div className="grid grid-cols-4 gap-3 mb-4">
        <div className="border border-slate-200 rounded-lg p-3">
          <p className="text-[10px] text-slate-500">Staff Quantity</p>
          <p className="text-xl font-bold text-[#A50034] tabular-nums">{metrics.totalStaff}</p>
        </div>
        <div className="border border-slate-200 rounded-lg p-3">
          <p className="text-[10px] text-slate-500">Fully Trained</p>
          <p className="text-xl font-bold text-[#0D9488] tabular-nums">{metrics.fullyTrained}</p>
        </div>
        <div className="border border-slate-200 rounded-lg p-3">
          <p className="text-[10px] text-slate-500">Overall Completion</p>
          <p className="text-xl font-bold text-[#6D5BD0] tabular-nums">{formatPct(metrics.overallRate)}</p>
        </div>
        <div className="border border-slate-200 rounded-lg p-3">
          <p className="text-[10px] text-slate-500">Available Lessons</p>
          <p className="text-xl font-bold text-[#D97706] tabular-nums">
            {metrics.availableLessons} / {metrics.totalLessons}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4 text-[11px]">
        <div className="border border-slate-200 rounded-lg p-3">
          <p className="font-semibold">IVI Division ({metrics.ivi.teamCount} teams)</p>
          <p className="tabular-nums text-slate-700 mt-0.5">
            {metrics.ivi.completedCount} / {metrics.ivi.staffCount} staff · {formatPct(metrics.ivi.rate)}
          </p>
        </div>
        <div className="border border-slate-200 rounded-lg p-3">
          <p className="font-semibold">Common Division ({metrics.common.teamCount} teams)</p>
          <p className="tabular-nums text-slate-700 mt-0.5">
            {metrics.common.completedCount} / {metrics.common.staffCount} staff · {formatPct(metrics.common.rate)}
          </p>
        </div>
      </div>

      <h2 className="text-sm font-semibold mb-2">Team Completion Breakdown ({teams.length} teams)</h2>
      <table className="w-full text-left border-collapse text-[10px] mb-5">
        <thead>
          <tr className="border-b border-slate-300 bg-slate-50">
            <th className="py-1.5 px-2">Team</th>
            <th className="py-1.5 px-2">Division</th>
            <th className="py-1.5 px-2">Group</th>
            <th className="py-1.5 px-2 text-right">Headcount</th>
            <th className="py-1.5 px-2 text-right">Trained</th>
            <th className="py-1.5 px-2 text-right">Rate</th>
            <th className="py-1.5 px-2">Status</th>
            <th className="py-1.5 px-2">Notes</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {teams.map((t) => {
            const st = getTeamStatus(t);
            const label = st === 'complete' ? 'Complete' : st === 'in_progress' ? 'In Progress' : 'Pending';
            return (
              <tr key={t.id}>
                <td className="py-1 px-2 font-medium">{t.name}</td>
                <td className="py-1 px-2">{t.division}</td>
                <td className="py-1 px-2">{t.group}</td>
                <td className="py-1 px-2 text-right tabular-nums">{t.headcount}</td>
                <td className="py-1 px-2 text-right tabular-nums">{t.completedCount}</td>
                <td className="py-1 px-2 text-right tabular-nums">{formatPct(getTeamRate(t))}</td>
                <td className="py-1 px-2">{label}</td>
                <td className="py-1 px-2 text-slate-600">{t.notes || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="print-avoid-break">
        <h2 className="text-sm font-semibold mb-1.5">
          Available Lessons ({availableLessons.length} / {lessons.length})
        </h2>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[9.5px] text-slate-700">
          {availableLessons.map((l) => (
            <div key={l.id}>
              <span className="font-mono font-semibold">{l.code.replace(/^EP_/i, 'EP ')}</span> · {l.title}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
