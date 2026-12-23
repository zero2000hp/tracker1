import * as XLSX from 'xlsx';
import {
  ELIGIBLE_RANKS,
  formatPct,
  getDivisionFromGroup,
  getTeamRate,
  getTeamStatus,
  PARENT_GROUPS,
  shortTeamName,
  type DashboardMetrics,
  type ImportLog,
  type LessonRecord,
  type ProgramSettings,
  type TeamRecord,
} from '../types/dashboard';

export interface ParsedTeamCount {
  excelTeamName: string;
  count: number;
  matchedTeamId: string | null;
}

export interface HeadcountParseResult {
  fileName: string;
  sheetName: string;
  totalRows: number;
  eligibleRows: number;
  skippedByW: number;
  skippedByL: number;
  emptyTeamRows: number;
  detectedColumns: {
    colW: string;
    colL: string;
    colY: string;
    mode: 'exact_columns' | 'header_detected';
  };
  entries: ParsedTeamCount[];
  rankBreakdown: Record<string, number>;
}

const NORMALIZED_ELIGIBLE = new Map<string, string>(
  ELIGIBLE_RANKS.map((r) => [r.toLowerCase(), r])
);

function normalizeTeamKey(name: string): string {
  return shortTeamName(name).toLowerCase().replace(/\s+/g, ' ').trim();
}

function colIndexToLetter(idx: number): string {
  let num = idx;
  let letter = '';
  while (num >= 0) {
    letter = String.fromCharCode((num % 26) + 65) + letter;
    num = Math.floor(num / 26) - 1;
  }
  return letter;
}

function findBestColumnIndices(rows: unknown[][]): {
  headerRowIdx: number;
  colWIdx: number;
  colLIdx: number;
  colYIdx: number;
  mode: 'exact_columns' | 'header_detected';
} {
  const maxWidth = rows.slice(0, 10).reduce((m, r) => Math.max(m, Array.isArray(r) ? r.length : 0), 0);
  if (maxWidth > 24) {
    return {
      headerRowIdx: 0,
      colLIdx: 11,
      colWIdx: 22,
      colYIdx: 24,
      mode: 'exact_columns',
    };
  }

  let colLIdx = 0;
  let colWIdx = 1;
  let colYIdx = 2;
  let headerRowIdx = 0;

  for (let r = 0; r < Math.min(5, rows.length); r += 1) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    let foundTeam = -1;
    let foundStatus = -1;
    let foundRank = -1;

    row.forEach((cell, cIdx) => {
      const label = String(cell ?? '').toLowerCase().trim();
      if (foundTeam === -1 && (label.includes('team') || label.includes('department') || label.includes('org') || label === 'y')) {
        foundTeam = cIdx;
      }
      if (foundStatus === -1 && (label.includes('type') || label.includes('category') || label.includes('worker') || label === 'w')) {
        foundStatus = cIdx;
      }
      if (foundRank === -1 && (label.includes('rank') || label.includes('position') || label.includes('grade') || label.includes('title') || label === 'l')) {
        foundRank = cIdx;
      }
    });

    if (foundTeam !== -1 && (foundStatus !== -1 || foundRank !== -1)) {
      headerRowIdx = r;
      colYIdx = foundTeam;
      colWIdx = foundStatus !== -1 ? foundStatus : Math.min(1, row.length - 1);
      colLIdx = foundRank !== -1 ? foundRank : 0;
      break;
    }
  }

  return {
    headerRowIdx,
    colLIdx,
    colWIdx,
    colYIdx,
    mode: 'header_detected',
  };
}

export async function parseHeadcountWorkbook(
  file: File,
  existingTeams: TeamRecord[]
): Promise<HeadcountParseResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error('The selected workbook contains no sheets.');
  }
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (rows.length < 2) {
    throw new Error('The spreadsheet has no data rows to import.');
  }

  const { headerRowIdx, colLIdx, colWIdx, colYIdx, mode } = findBestColumnIndices(rows);

  const teamLookup = new Map<string, string>();
  for (const t of existingTeams) {
    teamLookup.set(normalizeTeamKey(t.name), t.id);
    teamLookup.set(t.name.toLowerCase().trim(), t.id);
  }

  const counts = new Map<string, { display: string; count: number }>();
  const rankBreakdown: Record<string, number> = {};
  let totalRows = 0;
  let eligibleRows = 0;
  let skippedByW = 0;
  let skippedByL = 0;
  let emptyTeamRows = 0;

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const hasAnyValue = row.some((v) => String(v ?? '').trim() !== '');
    if (!hasAnyValue) continue;
    totalRows += 1;

    const valW = String(row[colWIdx] ?? '').trim();
    const valL = String(row[colLIdx] ?? '').trim();
    const valY = String(row[colYIdx] ?? '').trim();

    if (valW.toLowerCase() !== 'staff') {
      skippedByW += 1;
      continue;
    }

    const matchedRank = NORMALIZED_ELIGIBLE.get(valL.toLowerCase());
    if (!matchedRank) {
      skippedByL += 1;
      continue;
    }

    if (!valY) {
      emptyTeamRows += 1;
      continue;
    }

    eligibleRows += 1;
    rankBreakdown[matchedRank] = (rankBreakdown[matchedRank] || 0) + 1;

    const key = normalizeTeamKey(valY);
    const prev = counts.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(key, { display: valY, count: 1 });
    }
  }

  const entries: ParsedTeamCount[] = Array.from(counts.entries())
    .map(([key, item]) => ({
      excelTeamName: item.display,
      count: item.count,
      matchedTeamId: teamLookup.get(key) ?? null,
    }))
    .sort((a, b) => {
      if (Boolean(a.matchedTeamId) !== Boolean(b.matchedTeamId)) {
        return a.matchedTeamId ? -1 : 1;
      }
      return b.count - a.count;
    });

  return {
    fileName: file.name,
    sheetName,
    totalRows,
    eligibleRows,
    skippedByW,
    skippedByL,
    emptyTeamRows,
    detectedColumns: {
      colW: colIndexToLetter(colWIdx),
      colL: colIndexToLetter(colLIdx),
      colY: colIndexToLetter(colYIdx),
      mode,
    },
    entries,
    rankBreakdown,
  };
}

function triggerDownload(name: string, content: string, mimeType: string): void {
  const blob = new Blob([`\uFEFF${content}`], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sortTeamsOriginalOrder(teams: TeamRecord[]): TeamRecord[] {
  return teams.slice().sort((a, b) => {
    if (a.division !== b.division) {
      return a.division === 'Common' ? -1 : 1;
    }
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  });
}

export function buildClipboardTsv(teams: TeamRecord[]): string {
  const sorted = sortTeamsOriginalOrder(teams);
  const header = [
    'Team / Part',
    'Division',
    'Headcount',
    'Fully trained',
    'Remaining / unreported',
    'Completion rate',
    'Last updated',
  ];
  const rows = sorted.map((u) => [
    u.name,
    u.division,
    u.headcount,
    u.completedCount,
    Math.max(0, u.headcount - u.completedCount),
    formatPct(getTeamRate(u)),
    u.reported ? new Date(u.updatedAt).toLocaleString('en-GB') : '',
  ]);
  return [header, ...rows]
    .map((r) => r.map((v) => String(v).replace(/[\t\r\n]+/g, ' ')).join('\t'))
    .join('\r\n');
}

export interface PastedExcelParseResult {
  changes: Array<{ team: TeamRecord; newHeadcount: number; newCompletedCount: number }>;
  invalidRows: number[];
  skippedMissing: number;
  error?: string;
}

export function parsePastedExcelTsv(rawText: string, teams: TeamRecord[]): PastedExcelParseResult {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .filter(Boolean);

  if (lines.length < 2) {
    return { changes: [], invalidRows: [], skippedMissing: 0, error: 'Paste a table including the header row.' };
  }

  const headers = lines[0].split('\t').map((x) => x.trim().toLowerCase());
  const ni = headers.indexOf('team / part');
  const hi = headers.indexOf('headcount');
  const di = headers.indexOf('fully trained');

  if (ni < 0 || hi < 0 || di < 0) {
    return {
      changes: [],
      invalidRows: [],
      skippedMissing: 0,
      error: 'Required headers: Team / Part, Headcount, Fully trained.',
    };
  }

  const changes: Array<{ team: TeamRecord; newHeadcount: number; newCompletedCount: number }> = [];
  const invalidRows: number[] = [];
  let skippedMissing = 0;
  const seen = new Set<string>();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split('\t');
    const rawName = (cols[ni] || '').trim().toLowerCase();
    const shortRaw = normalizeTeamKey(cols[ni] || '');
    const team = teams.find(
      (t) => t.name.toLowerCase() === rawName || normalizeTeamKey(t.name) === shortRaw
    );
    if (!team) {
      skippedMissing += 1;
      continue;
    }

    const hStr = (cols[hi] || '').trim();
    const dStr = (cols[di] || '').trim();
    const hVal = Number(hStr);
    const dVal = Number(dStr);

    if (
      !/^\d+$/.test(hStr) ||
      !/^\d+$/.test(dStr) ||
      !Number.isSafeInteger(hVal) ||
      !Number.isSafeInteger(dVal) ||
      dVal > hVal ||
      seen.has(team.id)
    ) {
      invalidRows.push(i + 1);
      continue;
    }

    seen.add(team.id);
    changes.push({ team, newHeadcount: hVal, newCompletedCount: dVal });
  }

  if (invalidRows.length > 0) {
    return {
      changes: [],
      invalidRows,
      skippedMissing,
      error: `No changes applied. Invalid or duplicate rows: ${invalidRows.join(', ')}`,
    };
  }
  if (changes.length === 0) {
    return {
      changes: [],
      invalidRows: [],
      skippedMissing,
      error: `No matching teams found (${skippedMissing} unmatched rows skipped).`,
    };
  }

  return { changes, invalidRows: [], skippedMissing };
}

export function exportProgressToCsv(teams: TeamRecord[]): void {
  const sorted = sortTeamsOriginalOrder(teams);
  const rows = [
    [
      'Team / Part',
      'Division',
      'Headcount',
      'Fully trained',
      'Remaining / unreported',
      'Completion rate',
      'Last updated',
    ],
    ...sorted.map((u) => [
      u.name,
      u.division,
      u.headcount,
      u.completedCount,
      Math.max(0, u.headcount - u.completedCount),
      formatPct(getTeamRate(u)),
      u.reported ? new Date(u.updatedAt).toLocaleString('en-GB') : '',
    ]),
  ];
  const csv = rows
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
  triggerDownload('AX_Copilot_Progress.csv', csv, 'text/csv;charset=utf-8');
}

// Compatible with original standalone HTML v4 backup JSON format
export interface OriginalBackupPayload {
  version: 4;
  units: Array<{
    id: string;
    group: string;
    name: string;
    hc: number;
    completedPeople: number;
    updated: string;
  }>;
  lessons: boolean[];
  needsRecheck: boolean;
}

export function exportBackupJson(
  teams: TeamRecord[],
  lessons: LessonRecord[],
  revalidationPending: boolean
): void {
  const sortedLessons = lessons.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  const payload: OriginalBackupPayload = {
    version: 4,
    units: teams.map((u) => ({
      id: u.id,
      group: u.group,
      name: u.name,
      hc: u.headcount,
      completedPeople: u.completedCount,
      updated: u.reported ? new Date(u.updatedAt).toLocaleString('en-GB') : '',
    })),
    lessons: sortedLessons.map((l) => l.available),
    needsRecheck: revalidationPending,
  };
  triggerDownload(
    'AX_Copilot_Backup.json',
    JSON.stringify(payload, null, 2),
    'application/json'
  );
}

export function parseBackupJson(rawText: string): {
  teams: TeamRecord[];
  lessonFlags: boolean[];
  needsRecheck: boolean;
} {
  const parsed = JSON.parse(rawText) as Partial<OriginalBackupPayload>;
  if (
    !Array.isArray(parsed.units) ||
    !Array.isArray(parsed.lessons) ||
    parsed.lessons.length !== 30
  ) {
    throw new Error('Invalid backup format. Expected version 4 backup with 30 lessons.');
  }

  const validGroups = new Set<string>(PARENT_GROUPS);
  const now = new Date().toISOString();

  const teams: TeamRecord[] = parsed.units.map((u, idx) => {
    if (
      typeof u.name !== 'string' ||
      typeof u.id !== 'string' ||
      !validGroups.has(u.group) ||
      !Number.isSafeInteger(u.hc) ||
      u.hc < 0 ||
      !Number.isSafeInteger(u.completedPeople) ||
      u.completedPeople < 0 ||
      u.completedPeople > u.hc
    ) {
      throw new Error(`Invalid team entry at row ${idx + 1}.`);
    }

    const safeId = u.id.replace(/[^a-zA-Z0-9_-]/g, '_') || `backup_${idx}`;
    return {
      id: safeId,
      name: u.name.trim(),
      division: getDivisionFromGroup(u.group),
      group: u.group,
      headcount: u.hc,
      completedCount: u.completedPeople,
      reported: Boolean(u.updated) || u.completedPeople > 0,
      notes: '',
      sortOrder: idx + 1,
      updatedAt: now,
    };
  });

  return {
    teams,
    lessonFlags: parsed.lessons.map(Boolean),
    needsRecheck: Boolean(parsed.needsRecheck),
  };
}

export function exportSampleTemplate(teams: TeamRecord[]): void {
  const rows: Array<Record<string, string>> = [];
  for (const team of teams) {
    const sampleCount = Math.max(1, Math.min(2, team.headcount));
    for (let i = 0; i < sampleCount; i += 1) {
      rows.push({
        'Column L (Rank)': i === 0 ? 'Staff' : 'Senior Manager',
        'Column W (Employment Type)': 'Staff',
        'Column Y (Team Name)': team.name,
      });
    }
  }
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet['!cols'] = [{ wch: 22 }, { wch: 26 }, { wch: 36 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, 'HC User Sample');
  XLSX.writeFile(wb, 'HC_User_Import_Template.xlsx');
}

export function exportProgressToExcel(params: {
  settings: ProgramSettings;
  metrics: DashboardMetrics;
  teams: TeamRecord[];
  lessons: LessonRecord[];
  importLogs: ImportLog[];
}): void {
  const { settings, metrics, teams, lessons, importLogs } = params;
  const wb = XLSX.utils.book_new();

  const summaryRows = [
    ['Metric', 'Value', 'Detail'],
    ['Program Title', settings.title, settings.subtitle],
    ['Exported At', new Date().toLocaleString(), ''],
    ['Source Headcount File', settings.sourceFileName || 'Not imported', settings.lastImportAt || ''],
    ['Staff Quantity', metrics.totalStaff, 'Across tracked teams'],
    ['Fully Trained', metrics.fullyTrained, 'Completed every available lesson'],
    ['Overall Completion Rate', `${metrics.overallRate.toFixed(1)}%`, 'Headcount-weighted rate'],
    ['Teams Complete', `${metrics.teamsComplete} / ${metrics.totalTeams}`, `${metrics.teamsCompleteRate.toFixed(1)}% of teams fully trained`],
    ['Teams In Progress', metrics.teamsInProgress, 'Reported with remaining staff'],
    ['Teams Pending', metrics.teamsPending, 'No reported result yet'],
    ['Available Lessons', `${metrics.availableLessons} / ${metrics.totalLessons}`, 'Editable course catalog'],
    ['IVI Division Completion', `${metrics.ivi.rate.toFixed(1)}%`, `${metrics.ivi.completedCount} / ${metrics.ivi.staffCount} staff (${metrics.ivi.teamCount} teams)`],
    ['Common Division Completion', `${metrics.common.rate.toFixed(1)}%`, `${metrics.common.completedCount} / ${metrics.common.staffCount} staff (${metrics.common.teamCount} teams)`],
    ['Formula Note', settings.formulaNote, ''],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 26 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Overview');

  const sortedTeams = sortTeamsOriginalOrder(teams);
  const teamRows = sortedTeams.map((t) => {
    const status = getTeamStatus(t);
    const statusLabel = status === 'complete' ? 'Complete' : status === 'in_progress' ? 'In Progress' : 'Pending';
    return {
      Team: t.name,
      Division: t.division,
      Group: t.group,
      Headcount: t.headcount,
      'Fully Trained': t.completedCount,
      Remaining: Math.max(0, t.headcount - t.completedCount),
      'Completion (%)': Number(getTeamRate(t).toFixed(1)),
      Status: statusLabel,
      Reported: t.reported ? 'Yes' : 'No',
      Notes: t.notes,
      'Updated At': t.reported ? new Date(t.updatedAt).toLocaleString() : 'Not reported',
    };
  });
  const teamsSheet = XLSX.utils.json_to_sheet(teamRows);
  teamsSheet['!cols'] = [
    { wch: 36 }, { wch: 10 }, { wch: 30 }, { wch: 11 }, { wch: 13 },
    { wch: 11 }, { wch: 14 }, { wch: 13 }, { wch: 10 }, { wch: 28 }, { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, teamsSheet, 'Teams');

  const lessonRows = lessons.map((l) => ({
    Code: l.code.replace('_', ' '),
    Title: l.title,
    Section: l.module,
    Available: l.available ? 'Available' : 'Coming soon',
    'Updated At': new Date(l.updatedAt).toLocaleString(),
  }));
  const lessonsSheet = XLSX.utils.json_to_sheet(lessonRows);
  lessonsSheet['!cols'] = [{ wch: 10 }, { wch: 62 }, { wch: 16 }, { wch: 14 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, lessonsSheet, 'Course Catalog');

  const logRows = importLogs.map((log) => ({
    'File Name': log.fileName,
    'Total Rows': log.totalRows,
    'Eligible Rows': log.eligibleRows,
    'Matched Teams': log.matchedTeams,
    'Resulting Headcount': log.totalHeadcount,
    'Imported At': new Date(log.importedAt).toLocaleString(),
  }));
  const logSheet = XLSX.utils.json_to_sheet(
    logRows.length > 0
      ? logRows
      : [{ 'File Name': 'No imports recorded yet', 'Total Rows': 0, 'Eligible Rows': 0, 'Matched Teams': 0, 'Resulting Headcount': metrics.totalStaff, 'Imported At': '' }]
  );
  logSheet['!cols'] = [{ wch: 30 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 18 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, logSheet, 'Import History');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `AX_Copilot_Training_Progress_${stamp}.xlsx`);
}
