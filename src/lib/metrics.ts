import type {
  DashboardMetrics,
  Division,
  DivisionSummary,
  TeamRecord,
} from '../types/dashboard';
import { getTeamRate, getTeamStatus } from '../types/dashboard';

function summarizeDivision(teams: TeamRecord[], division: Division): DivisionSummary {
  const subset = teams.filter((t) => t.division === division);
  const staffCount = subset.reduce((sum, t) => sum + t.headcount, 0);
  const completedCount = subset.reduce((sum, t) => sum + t.completedCount, 0);
  const teamsComplete = subset.filter((t) => getTeamStatus(t) === 'complete').length;
  const rate = staffCount > 0 ? Math.min(100, (completedCount / staffCount) * 100) : 0;

  return {
    division,
    teamCount: subset.length,
    staffCount,
    completedCount,
    rate,
    teamsComplete,
  };
}

export function computeDashboardMetrics(
  teams: TeamRecord[],
  lessons: Array<{ available: boolean }>
): DashboardMetrics {
  const totalStaff = teams.reduce((sum, t) => sum + t.headcount, 0);
  const fullyTrained = teams.reduce((sum, t) => sum + t.completedCount, 0);
  const overallRate = totalStaff > 0 ? Math.min(100, (fullyTrained / totalStaff) * 100) : 0;

  const totalTeams = teams.length;
  let teamsComplete = 0;
  let teamsInProgress = 0;
  let teamsPending = 0;

  for (const team of teams) {
    const status = getTeamStatus(team);
    if (status === 'complete') teamsComplete += 1;
    else if (status === 'in_progress') teamsInProgress += 1;
    else teamsPending += 1;
  }

  const teamsCompleteRate = totalTeams > 0 ? (teamsComplete / totalTeams) * 100 : 0;
  const availableLessons = lessons.filter((l) => l.available).length;
  const totalLessons = lessons.length;

  const ivi = summarizeDivision(teams, 'IVI');
  const common = summarizeDivision(teams, 'Common');

  const eligibleForRank = teams
    .filter((t) => t.headcount > 0)
    .sort((a, b) => getTeamRate(b) - getTeamRate(a));

  const topTeams = eligibleForRank.slice(0, 5);
  const attentionTeams = eligibleForRank.slice().reverse().slice(0, 5);

  return {
    totalStaff,
    fullyTrained,
    overallRate,
    totalTeams,
    teamsComplete,
    teamsInProgress,
    teamsPending,
    teamsCompleteRate,
    availableLessons,
    totalLessons,
    ivi,
    common,
    topTeams,
    attentionTeams,
  };
}
