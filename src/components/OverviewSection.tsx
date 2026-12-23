import { AlertCircle, ArrowRight, Check } from 'lucide-react';
import type { DashboardMetrics, ProgramSettings, TeamRecord } from '../types/dashboard';
import { formatPct, getTeamRate, shortTeamName } from '../types/dashboard';

interface OverviewSectionProps {
  settings: ProgramSettings;
  metrics: DashboardMetrics;
  onDismissRevalidation: () => void;
  onOpenCatalog: () => void;
  onOpenTeams: () => void;
  onEditTeam: (team: TeamRecord) => void;
}

function DonutGauge({
  percent,
  centerValue,
  centerLabel,
  strokeColor,
  valueColor = '#0F172A',
  size = 172,
  strokeWidth = 24,
}: {
  percent: number;
  centerValue: string;
  centerLabel: string;
  strokeColor: string;
  valueColor?: string;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const cx = size / 2;
  const cy = size / 2;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#E6EAF2" strokeWidth={strokeWidth} />
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="butt"
          className="transition-all duration-300 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span
          className="text-[28px] font-extrabold tracking-tight tabular-nums leading-none"
          style={{ color: valueColor }}
        >
          {centerValue}
        </span>
        <span className="mt-1.5 text-[12px] text-slate-500">{centerLabel}</span>
      </div>
    </div>
  );
}

export function OverviewSection({
  settings,
  metrics,
  onDismissRevalidation,
  onOpenCatalog,
  onOpenTeams,
  onEditTeam,
}: OverviewSectionProps) {
  const barMaxHeight = 148;
  const iviBarHeight = Math.max(3, Math.round((metrics.ivi.rate / 100) * barMaxHeight));
  const commonBarHeight = Math.max(3, Math.round((metrics.common.rate / 100) * barMaxHeight));

  return (
    <div className="space-y-5">
      {/* Amber methodology notice bar matching original HTML */}
      <div className="rounded-xl bg-[#FFF7E3] border border-[#F2DBA1] px-4 py-3.5 text-[13px] leading-relaxed text-[#202B41]">
        <strong className="font-bold">
          Completion rate = employees who completed every Available lesson ÷ total eligible staff × 100%.
        </strong>{' '}
        Headcounts are based on{' '}
        <span className="font-medium">{settings.sourceFileName || 'HC User NOV.xlsx'}</span>, matching team names in
        column Y, with column W = Staff and column L restricted to Staff, Expert, Assistant manager, Manager, and Senior
        Manager. Update the completion count when you change lesson availability; historical counts are not
        automatically revalidated.
      </div>

      {/* Revalidation reminder banner when lesson availability changed */}
      {settings.revalidationPending && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-[13px] text-amber-950">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Completion counts need review after lesson availability changed. Re-enter fully trained employee counts
              for the new set of Available lessons.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenTeams}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-medium text-amber-900 hover:bg-amber-100/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              Review Teams
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDismissRevalidation}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 text-xs font-medium text-white hover:bg-amber-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              Mark Reviewed
            </button>
          </div>
        </div>
      )}

      {/* 4 KPI Summary Cards matching original HTML accents */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print-avoid-break">
        <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] overflow-hidden">
          <div className="h-[4px] bg-[#A50034]" />
          <div className="px-5 py-4">
            <p className="text-[13px] text-[#202B41]">Staff Quantity</p>
            <p className="mt-2 text-[30px] font-extrabold tracking-tight leading-none text-[#A50034] tabular-nums">
              {metrics.totalStaff.toLocaleString('en-US')}
            </p>
            <p className="mt-2 text-[12px] text-[#64748B]">Across tracked teams</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] overflow-hidden">
          <div className="h-[4px] bg-[#0F9B88]" />
          <div className="px-5 py-4">
            <p className="text-[13px] text-[#202B41]">Fully trained</p>
            <p className="mt-2 text-[30px] font-extrabold tracking-tight leading-none text-[#0F9B88] tabular-nums">
              {metrics.fullyTrained.toLocaleString('en-US')}
            </p>
            <p className="mt-2 text-[12px] text-[#64748B]">Completed every available lesson</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] overflow-hidden">
          <div className="h-[4px] bg-[#7555DF]" />
          <div className="px-5 py-4">
            <p className="text-[13px] text-[#202B41]">Overall completion</p>
            <p className="mt-2 text-[30px] font-extrabold tracking-tight leading-none text-[#7555DF] tabular-nums">
              {formatPct(metrics.overallRate)}
            </p>
            <p className="mt-2 text-[12px] text-[#64748B]">Headcount-weighted rate</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="text-left bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] overflow-hidden hover:border-amber-300 transition-colors cursor-pointer"
        >
          <div className="h-[4px] bg-[#ED9A18]" />
          <div className="px-5 py-4">
            <p className="text-[13px] text-[#202B41]">Available lessons</p>
            <p className="mt-2 text-[30px] font-extrabold tracking-tight leading-none text-[#ED9A18] tabular-nums">
              {metrics.availableLessons} / {metrics.totalLessons}
            </p>
            <p className="mt-2 text-[12px] text-[#64748B]">Editable in the course catalog</p>
          </div>
        </button>
      </div>

      {/* Original HTML dashboard-top layout: 2 donuts (1.55fr) + Division bar chart (0.85fr) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.55fr_0.85fr] gap-4 items-stretch print-avoid-break">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Card 1: Overall Completion Donut */}
          <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] p-5 flex flex-col">
            <h2 className="text-[18px] font-bold text-[#202B41]">Overall Completion</h2>
            <div className="flex-1 flex flex-col items-center justify-center py-4">
              <DonutGauge
                percent={metrics.overallRate}
                centerValue={formatPct(metrics.overallRate)}
                centerLabel="Fully trained"
                strokeColor="#14B8A6"
              />
              <p className="mt-4 text-[14px] font-bold text-[#202B41] tabular-nums">
                {metrics.fullyTrained.toLocaleString('en-US')} / {metrics.totalStaff.toLocaleString('en-US')} people
                completed
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[12px] text-[#202B41]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#14B8A6] shrink-0" />
                  Completed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#E6EAF2] shrink-0" />
                  Remaining / unreported
                </span>
              </div>
            </div>
          </div>

          {/* Card 2: Teams Fully Complete Donut */}
          <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] p-5 flex flex-col">
            <h2 className="text-[18px] font-bold text-[#202B41]">Teams Fully Complete</h2>
            <div className="flex-1 flex flex-col items-center justify-center py-4">
              <DonutGauge
                percent={metrics.teamsCompleteRate}
                centerValue={`${metrics.teamsComplete}/${metrics.totalTeams}`}
                centerLabel="Teams Completed"
                strokeColor="#16A085"
                valueColor="#166B60"
              />
              <p className="mt-4 text-[14px] font-bold text-[#202B41] tabular-nums">
                {metrics.teamsComplete} / {metrics.totalTeams} teams completed
              </p>
              <p className="mt-1 text-[12px] text-[#64748B] tabular-nums">
                {formatPct(metrics.teamsCompleteRate)} of teams fully trained
              </p>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-[#64748B]">
              A team counts as complete only when every eligible member has finished all Available lessons (Fully
              trained = Headcount). Teams without a reported result are shown as pending, not confirmed incomplete.
            </p>
          </div>
        </div>

        {/* Card 3: Completion by Division Bar Chart */}
        <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] p-5 flex flex-col">
          <h2 className="text-[18px] font-bold text-[#202B41]">Completion by Division</h2>

          <div className="flex-1 flex flex-col justify-end pt-4">
            <div className="relative h-[180px] flex flex-col justify-between border-b border-[#DCE2ED]">
              {[100, 75, 50, 25].map((tick) => (
                <div key={tick} className="w-full border-b border-[#EEF1F7]" aria-hidden="true" />
              ))}
              <div className="h-0" aria-hidden="true" />

              <div className="absolute inset-x-0 bottom-0 flex items-end justify-evenly px-4">
                <div className="flex flex-col items-center w-[43%]">
                  <strong className="mb-1.5 text-[13px] font-bold text-[#202B41] tabular-nums">
                    {formatPct(metrics.ivi.rate)}
                  </strong>
                  <div
                    className="w-[min(90px,80%)] rounded-t-[9px] transition-all duration-300 ease-out"
                    style={{
                      height: `${iviBarHeight}px`,
                      background: 'linear-gradient(0deg, #6d5df5, #3aade8)',
                    }}
                    title={`IVI: ${metrics.ivi.completedCount} / ${metrics.ivi.staffCount} staff (${formatPct(metrics.ivi.rate)})`}
                  />
                </div>

                <div className="flex flex-col items-center w-[43%]">
                  <strong className="mb-1.5 text-[13px] font-bold text-[#202B41] tabular-nums">
                    {formatPct(metrics.common.rate)}
                  </strong>
                  <div
                    className="w-[min(90px,80%)] rounded-t-[9px] transition-all duration-300 ease-out"
                    style={{
                      height: `${commonBarHeight}px`,
                      background: 'linear-gradient(0deg, #e56a29, #f6b54d)',
                    }}
                    title={`Common: ${metrics.common.completedCount} / ${metrics.common.staffCount} staff (${formatPct(metrics.common.rate)})`}
                  />
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex justify-evenly gap-4 text-center">
              <div className="w-[43%]">
                <b className="block text-[13px] text-[#202B41] tabular-nums">
                  IVI ({metrics.ivi.teamCount} teams)
                </b>
                <small className="text-[12px] text-[#64748B] tabular-nums">
                  {metrics.ivi.completedCount} / {metrics.ivi.staffCount} staff
                </small>
              </div>
              <div className="w-[43%]">
                <b className="block text-[13px] text-[#202B41] tabular-nums">
                  Common ({metrics.common.teamCount} teams)
                </b>
                <small className="text-[12px] text-[#64748B] tabular-nums">
                  {metrics.common.completedCount} / {metrics.common.staffCount} staff
                </small>
              </div>
            </div>
          </div>

          <p className="mt-4 text-[12px] leading-relaxed text-[#64748B]">
            IVI: IVI Division + IVI PE Team. Common: Business Management, HR/Supporting, Innovation, and SHEE.
          </p>
        </div>
      </div>

      {/* Bottom 2-column Ranked Team Lists matching original HTML short() and bar coloring */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-4 print-avoid-break">
        <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-[18px] font-bold text-[#202B41]">Top Teams</h2>
            <button
              type="button"
              onClick={onOpenTeams}
              className="no-print text-xs font-medium text-[#64748B] hover:text-[#202B41] transition-colors cursor-pointer"
            >
              View all teams
            </button>
          </div>
          <div className="space-y-3">
            {metrics.topTeams.map((team) => {
              const rate = getTeamRate(team);
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => onEditTeam(team)}
                  className="w-full flex items-center gap-3 py-0.5 rounded-md hover:bg-slate-50 transition-colors cursor-pointer text-left text-[12.5px]"
                >
                  <span className="flex-1 min-w-0 truncate text-[#202B41]">
                    {shortTeamName(team.name)}
                  </span>
                  <div className="w-[32%] min-w-[70px] h-[10px] rounded-full bg-[#E9EDF5] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${rate}%`,
                        backgroundColor: rate >= 80 ? '#14B8A6' : '#F59E0B',
                      }}
                    />
                  </div>
                  <b className="w-12 text-right text-[12.5px] font-bold text-[#202B41] tabular-nums shrink-0">
                    {formatPct(rate)}
                  </b>
                </button>
              );
            })}
            {metrics.topTeams.length === 0 && (
              <p className="text-xs text-[#64748B] py-4 text-center">No data</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E4E8F2] shadow-[0_5px_22px_rgba(25,42,71,0.05)] p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-[18px] font-bold text-[#202B41]">Teams Needing Attention</h2>
            <button
              type="button"
              onClick={onOpenTeams}
              className="no-print text-xs font-medium text-[#64748B] hover:text-[#202B41] transition-colors cursor-pointer"
            >
              Update progress
            </button>
          </div>
          <div className="space-y-3">
            {metrics.attentionTeams.map((team) => {
              const rate = getTeamRate(team);
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => onEditTeam(team)}
                  className="w-full flex items-center gap-3 py-0.5 rounded-md hover:bg-slate-50 transition-colors cursor-pointer text-left text-[12.5px]"
                >
                  <span className="flex-1 min-w-0 truncate text-[#202B41]">
                    {shortTeamName(team.name)}
                  </span>
                  <div className="w-[32%] min-w-[70px] h-[10px] rounded-full bg-[#E9EDF5] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${rate}%`,
                        backgroundColor: rate >= 80 ? '#14B8A6' : '#F59E0B',
                      }}
                    />
                  </div>
                  <b className="w-12 text-right text-[12.5px] font-bold text-[#202B41] tabular-nums shrink-0">
                    {formatPct(rate)}
                  </b>
                </button>
              );
            })}
            {metrics.attentionTeams.length === 0 && (
              <p className="text-xs text-[#64748B] py-4 text-center">No data</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
