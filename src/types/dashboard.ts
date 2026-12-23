export type Division = 'IVI' | 'Common';

export type TeamStatus = 'complete' | 'in_progress' | 'pending';

export type ActiveTab = 'overview' | 'teams' | 'catalog';

export const SCHEMA_LIMITS = {
  TITLE_MAX: 120,
  SUBTITLE_MAX: 200,
  FORMULA_NOTE_MAX: 1000,
  TEAM_NAME_MAX: 120,
  GROUP_MAX: 80,
  NOTES_MAX: 500,
  HEADCOUNT_MAX: 10000,
  LESSON_CODE_MAX: 30,
  LESSON_CODE_PATTERN: /^[a-zA-Z0-9_\-.]+$/,
  LESSON_TITLE_MAX: 160,
  LESSON_MODULE_MAX: 80,
  LESSON_DESC_MAX: 400,
  DURATION_MAX: 1440,
  FILENAME_MAX: 200,
} as const;

export const ELIGIBLE_RANKS = [
  'Staff',
  'Expert',
  'Assistant manager',
  'Manager',
  'Senior Manager',
] as const;

export const PARENT_GROUPS = [
  'LGEVH Business Management Department',
  'LGEVH HR/Supporting Department',
  'LGEVH IVI Division',
  'LGEVH IVI PE Team',
  'LGEVH Innovation Team',
  'LGEVH SHEE Team',
] as const;

export const DIVISION_GROUPS: Record<Division, string[]> = {
  IVI: ['LGEVH IVI Division', 'LGEVH IVI PE Team'],
  Common: [
    'LGEVH Business Management Department',
    'LGEVH HR/Supporting Department',
    'LGEVH Innovation Team',
    'LGEVH SHEE Team',
  ],
};

export function getDivisionFromGroup(group: string): Division {
  return group === 'LGEVH IVI Division' || group === 'LGEVH IVI PE Team' ? 'IVI' : 'Common';
}

export function shortTeamName(name: string): string {
  return name.replace(/^LGEVH\s+/i, '');
}

export interface ProgramSettings {
  title: string;
  subtitle: string;
  formulaNote: string;
  seeded: boolean;
  sourceFileName?: string;
  lastImportAt?: string;
  lastCatalogChangeAt?: string;
  revalidationPending: boolean;
  updatedAt: string;
}

export interface TeamRecord {
  id: string;
  name: string;
  division: Division;
  group: string;
  headcount: number;
  completedCount: number;
  reported: boolean;
  notes: string;
  sortOrder: number;
  updatedAt: string;
}

export interface LessonRecord {
  id: string;
  code: string;
  title: string;
  module: string;
  durationMinutes: number;
  available: boolean;
  description: string;
  sortOrder: number;
  updatedAt: string;
}

export interface ImportLog {
  id: string;
  fileName: string;
  totalRows: number;
  eligibleRows: number;
  matchedTeams: number;
  totalHeadcount: number;
  importedAt: string;
}

export interface DivisionSummary {
  division: Division;
  teamCount: number;
  staffCount: number;
  completedCount: number;
  rate: number;
  teamsComplete: number;
}

export interface DashboardMetrics {
  totalStaff: number;
  fullyTrained: number;
  overallRate: number;
  totalTeams: number;
  teamsComplete: number;
  teamsInProgress: number;
  teamsPending: number;
  teamsCompleteRate: number;
  availableLessons: number;
  totalLessons: number;
  ivi: DivisionSummary;
  common: DivisionSummary;
  topTeams: TeamRecord[];
  attentionTeams: TeamRecord[];
}

export function getTeamStatus(team: TeamRecord): TeamStatus {
  if (!team.reported) return 'pending';
  if (team.headcount > 0 && team.completedCount >= team.headcount) return 'complete';
  return 'in_progress';
}

export function getTeamRate(team: TeamRecord): number {
  if (team.headcount <= 0) return 0;
  return Math.min(100, (team.completedCount / team.headcount) * 100);
}

export function formatPct(value: number): string {
  return `${value.toFixed(1)}%`;
}

export function slugifyId(text: string): string {
  const cleaned = text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 64) || `item_${Date.now()}`;
}
