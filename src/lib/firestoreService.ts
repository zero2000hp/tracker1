import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  buildDefaultSettings,
  buildSeedLessons,
  buildSeedTeams,
} from '../data/seedData';
import {
  SCHEMA_LIMITS,
  slugifyId,
  type Division,
  type ImportLog,
  type LessonRecord,
  type ProgramSettings,
  type TeamRecord,
} from '../types/dashboard';
import { db, handleFirestoreError, OperationType } from './firebase';

const SETTINGS_PATH = 'settings';
const PROGRAM_DOC_ID = 'program';
const TEAMS_PATH = 'teams';
const LESSONS_PATH = 'lessons';
const IMPORT_LOGS_PATH = 'importLogs';

function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function sanitizeCode(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\-.]/g, '');
  return (cleaned || 'EP_00').slice(0, SCHEMA_LIMITS.LESSON_CODE_MAX);
}

export interface DashboardDataCallbacks {
  onSettings: (settings: ProgramSettings | null) => void;
  onTeams: (teams: TeamRecord[]) => void;
  onLessons: (lessons: LessonRecord[]) => void;
  onImportLogs: (logs: ImportLog[]) => void;
  onError: (err: unknown) => void;
}

export function subscribeToDashboardData(callbacks: DashboardDataCallbacks): () => void {
  const unsubSettings = onSnapshot(
    doc(db, SETTINGS_PATH, PROGRAM_DOC_ID),
    (snapshot) => {
      if (snapshot.exists()) {
        callbacks.onSettings(snapshot.data() as ProgramSettings);
      } else {
        callbacks.onSettings(null);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `${SETTINGS_PATH}/${PROGRAM_DOC_ID}`);
      } catch (wrapped) {
        callbacks.onError(wrapped);
      }
    }
  );

  const teamsQuery = query(
    collection(db, TEAMS_PATH),
    where('division', 'in', ['IVI', 'Common']),
    limit(200)
  );
  const unsubTeams = onSnapshot(
    teamsQuery,
    (snapshot) => {
      const rows: TeamRecord[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TeamRecord, 'id'>),
        }))
        .sort((a, b) => {
          if (a.division !== b.division) return a.division === 'Common' ? -1 : 1;
          return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
        });
      callbacks.onTeams(rows);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, TEAMS_PATH);
      } catch (wrapped) {
        callbacks.onError(wrapped);
      }
    }
  );

  const lessonsQuery = query(
    collection(db, LESSONS_PATH),
    where('available', 'in', [true, false]),
    limit(200)
  );
  const unsubLessons = onSnapshot(
    lessonsQuery,
    (snapshot) => {
      const rows: LessonRecord[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LessonRecord, 'id'>),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code));
      callbacks.onLessons(rows);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, LESSONS_PATH);
      } catch (wrapped) {
        callbacks.onError(wrapped);
      }
    }
  );

  const logsQuery = query(
    collection(db, IMPORT_LOGS_PATH),
    where('importedAt', '>', ''),
    orderBy('importedAt', 'desc'),
    limit(25)
  );
  const unsubLogs = onSnapshot(
    logsQuery,
    (snapshot) => {
      const rows: ImportLog[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ImportLog, 'id'>),
      }));
      callbacks.onImportLogs(rows);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, IMPORT_LOGS_PATH);
      } catch (wrapped) {
        callbacks.onError(wrapped);
      }
    }
  );

  return () => {
    unsubSettings();
    unsubTeams();
    unsubLessons();
    unsubLogs();
  };
}

// Seeds exact 27 LGEVH teams & 30 EP lessons on first run, and automatically upgrades
// earlier placeholder seed docs (team_01 / lesson_01 with placeholder title) cleanly.
export async function ensureInitialSeed(): Promise<boolean> {
  const settingsRef = doc(db, SETTINGS_PATH, PROGRAM_DOC_ID);
  try {
    const snap = await getDoc(settingsRef);
    const teamsSnap = await getDocs(
      query(collection(db, TEAMS_PATH), where('division', 'in', ['IVI', 'Common']), limit(200))
    );
    const lessonsSnap = await getDocs(
      query(collection(db, LESSONS_PATH), where('available', 'in', [true, false]), limit(200))
    );

    const hasPlaceholderTeams =
      teamsSnap.docs.some((d) => d.id === 'team_01' && !String(d.data().name || '').startsWith('LGEVH '));
    const hasPlaceholderLessons =
      lessonsSnap.docs.some(
        (d) => d.id === 'lesson_01' && d.data().title === 'Introduction to AX Copilot Workspace'
      );

    const needsFreshSeed = !snap.exists() || snap.data()?.seeded !== true || teamsSnap.empty || lessonsSnap.empty;
    if (!needsFreshSeed && !hasPlaceholderTeams && !hasPlaceholderLessons) {
      return false;
    }

    const batch = writeBatch(db);

    if (needsFreshSeed) {
      batch.set(settingsRef, buildDefaultSettings());
    }

    if (needsFreshSeed || hasPlaceholderTeams) {
      for (const oldDoc of teamsSnap.docs) {
        if (oldDoc.id.startsWith('team_') && /^team_\d+$/.test(oldDoc.id)) {
          batch.delete(oldDoc.ref);
        }
      }
      for (const team of buildSeedTeams()) {
        const { id, ...data } = team;
        batch.set(doc(db, TEAMS_PATH, id), data);
      }
    }

    if (needsFreshSeed || hasPlaceholderLessons) {
      for (const lesson of buildSeedLessons()) {
        const { id, ...data } = lesson;
        batch.set(doc(db, LESSONS_PATH, id), data);
      }
    }

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${SETTINGS_PATH}/${PROGRAM_DOC_ID}`);
  }
}

export async function updateTeamProgress(
  team: TeamRecord,
  completedCount: number,
  reported: boolean,
  notes: string
): Promise<void> {
  const safeCompleted = clampInt(completedCount, 0, team.headcount);
  const safeNotes = clampText(notes, SCHEMA_LIMITS.NOTES_MAX);
  const updatedAt = new Date().toISOString();

  try {
    await updateDoc(doc(db, TEAMS_PATH, team.id), {
      completedCount: safeCompleted,
      reported,
      notes: safeNotes,
      updatedAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${TEAMS_PATH}/${team.id}`);
  }
}

export async function updateTeamInlineCounts(
  team: TeamRecord,
  headcount: number,
  completedCount: number
): Promise<void> {
  const safeHC = clampInt(headcount, 0, SCHEMA_LIMITS.HEADCOUNT_MAX);
  const safeCompleted = clampInt(completedCount, 0, safeHC);
  const updatedAt = new Date().toISOString();

  try {
    await updateDoc(doc(db, TEAMS_PATH, team.id), {
      headcount: safeHC,
      completedCount: safeCompleted,
      reported: true,
      updatedAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${TEAMS_PATH}/${team.id}`);
  }
}

export async function bulkUpdateTeamsFromPaste(
  changes: Array<{ team: TeamRecord; newHeadcount: number; newCompletedCount: number }>
): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  for (const ch of changes) {
    const safeHC = clampInt(ch.newHeadcount, 0, SCHEMA_LIMITS.HEADCOUNT_MAX);
    const safeCompleted = clampInt(ch.newCompletedCount, 0, safeHC);
    batch.update(doc(db, TEAMS_PATH, ch.team.id), {
      headcount: safeHC,
      completedCount: safeCompleted,
      reported: true,
      updatedAt: now,
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, TEAMS_PATH);
  }
}

export async function saveTeam(input: {
  id?: string;
  name: string;
  division: Division;
  group: string;
  headcount: number;
  completedCount: number;
  reported: boolean;
  notes: string;
  sortOrder: number;
}): Promise<string> {
  const name = clampText(input.name, SCHEMA_LIMITS.TEAM_NAME_MAX);
  if (!name) throw new Error('Team name is required.');
  const group =
    clampText(input.group, SCHEMA_LIMITS.GROUP_MAX) ||
    (input.division === 'IVI' ? 'LGEVH IVI Division' : 'LGEVH Business Management Department');
  const headcount = clampInt(input.headcount, 0, SCHEMA_LIMITS.HEADCOUNT_MAX);
  const completedCount = clampInt(input.completedCount, 0, headcount);
  const notes = clampText(input.notes, SCHEMA_LIMITS.NOTES_MAX);
  const sortOrder = clampInt(input.sortOrder, 0, 10000);
  const updatedAt = new Date().toISOString();

  const teamId = input.id || `custom_${slugifyId(name)}_${Date.now().toString(36).slice(-4)}`;
  const payload = {
    name,
    division: input.division,
    group,
    headcount,
    completedCount,
    reported: input.reported,
    notes,
    sortOrder,
    updatedAt,
  };

  try {
    await setDoc(doc(db, TEAMS_PATH, teamId), payload);
    return teamId;
  } catch (err) {
    handleFirestoreError(err, input.id ? OperationType.UPDATE : OperationType.CREATE, `${TEAMS_PATH}/${teamId}`);
  }
}

export async function deleteTeam(teamId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, TEAMS_PATH, teamId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${TEAMS_PATH}/${teamId}`);
  }
}

export async function toggleLessonAvailability(
  lesson: LessonRecord,
  available: boolean,
  settings: ProgramSettings
): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.update(doc(db, LESSONS_PATH, lesson.id), {
    available,
    updatedAt: now,
  });

  batch.update(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
    title: settings.title,
    subtitle: settings.subtitle,
    formulaNote: settings.formulaNote,
    seeded: settings.seeded,
    ...(settings.sourceFileName ? { sourceFileName: settings.sourceFileName } : {}),
    ...(settings.lastImportAt ? { lastImportAt: settings.lastImportAt } : {}),
    lastCatalogChangeAt: now,
    revalidationPending: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${LESSONS_PATH}/${lesson.id}`);
  }
}

export async function bulkSetLessonAvailability(
  lessons: LessonRecord[],
  predicate: (lesson: LessonRecord, index: number) => boolean,
  settings: ProgramSettings
): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  const sorted = lessons.slice().sort((a, b) => a.sortOrder - b.sortOrder);

  sorted.forEach((lesson, idx) => {
    const nextAvail = predicate(lesson, idx);
    if (nextAvail !== lesson.available) {
      batch.update(doc(db, LESSONS_PATH, lesson.id), {
        available: nextAvail,
        updatedAt: now,
      });
    }
  });

  batch.update(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
    title: settings.title,
    subtitle: settings.subtitle,
    formulaNote: settings.formulaNote,
    seeded: settings.seeded,
    ...(settings.sourceFileName ? { sourceFileName: settings.sourceFileName } : {}),
    ...(settings.lastImportAt ? { lastImportAt: settings.lastImportAt } : {}),
    lastCatalogChangeAt: now,
    revalidationPending: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, LESSONS_PATH);
  }
}

export async function saveLesson(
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
  availabilityChanged: boolean,
  settings: ProgramSettings
): Promise<string> {
  const code = sanitizeCode(input.code);
  const title = clampText(input.title, SCHEMA_LIMITS.LESSON_TITLE_MAX);
  if (!title) throw new Error('Lesson title is required.');
  const moduleName = clampText(input.module, SCHEMA_LIMITS.LESSON_MODULE_MAX) || 'Basics';
  const durationMinutes = clampInt(input.durationMinutes, 0, SCHEMA_LIMITS.DURATION_MAX);
  const description = clampText(input.description, SCHEMA_LIMITS.LESSON_DESC_MAX);
  const sortOrder = clampInt(input.sortOrder, 0, 10000);
  const now = new Date().toISOString();

  const lessonId = input.id || `lesson_${slugifyId(code)}_${Date.now().toString(36).slice(-4)}`;
  const batch = writeBatch(db);

  batch.set(doc(db, LESSONS_PATH, lessonId), {
    code,
    title,
    module: moduleName,
    durationMinutes,
    available: input.available,
    description,
    sortOrder,
    updatedAt: now,
  });

  if (availabilityChanged) {
    batch.update(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
      title: settings.title,
      subtitle: settings.subtitle,
      formulaNote: settings.formulaNote,
      seeded: settings.seeded,
      ...(settings.sourceFileName ? { sourceFileName: settings.sourceFileName } : {}),
      ...(settings.lastImportAt ? { lastImportAt: settings.lastImportAt } : {}),
      lastCatalogChangeAt: now,
      revalidationPending: true,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    return lessonId;
  } catch (err) {
    handleFirestoreError(err, input.id ? OperationType.UPDATE : OperationType.CREATE, `${LESSONS_PATH}/${lessonId}`);
  }
}

export async function deleteLesson(lesson: LessonRecord, settings: ProgramSettings): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.delete(doc(db, LESSONS_PATH, lesson.id));

  if (lesson.available) {
    batch.update(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
      title: settings.title,
      subtitle: settings.subtitle,
      formulaNote: settings.formulaNote,
      seeded: settings.seeded,
      ...(settings.sourceFileName ? { sourceFileName: settings.sourceFileName } : {}),
      ...(settings.lastImportAt ? { lastImportAt: settings.lastImportAt } : {}),
      lastCatalogChangeAt: now,
      revalidationPending: true,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${LESSONS_PATH}/${lesson.id}`);
  }
}

export async function dismissRevalidationNotice(settings: ProgramSettings): Promise<void> {
  const now = new Date().toISOString();
  try {
    await updateDoc(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
      revalidationPending: false,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${SETTINGS_PATH}/${PROGRAM_DOC_ID}`);
  }
  void settings;
}

export async function restoreFromBackup(params: {
  existingTeams: TeamRecord[];
  existingLessons: LessonRecord[];
  backupTeams: TeamRecord[];
  lessonFlags: boolean[];
  needsRecheck: boolean;
  settings: ProgramSettings;
}): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  const newTeamIds = new Set(params.backupTeams.map((t) => t.id));
  for (const oldTeam of params.existingTeams) {
    if (!newTeamIds.has(oldTeam.id)) {
      batch.delete(doc(db, TEAMS_PATH, oldTeam.id));
    }
  }
  for (const t of params.backupTeams) {
    const { id, ...data } = t;
    batch.set(doc(db, TEAMS_PATH, id), {
      ...data,
      updatedAt: now,
    });
  }

  const sortedLessons = params.existingLessons.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  sortedLessons.forEach((lesson, idx) => {
    if (idx < params.lessonFlags.length) {
      batch.update(doc(db, LESSONS_PATH, lesson.id), {
        available: params.lessonFlags[idx],
        updatedAt: now,
      });
    }
  });

  batch.update(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
    title: params.settings.title,
    subtitle: params.settings.subtitle,
    formulaNote: params.settings.formulaNote,
    seeded: true,
    ...(params.settings.sourceFileName ? { sourceFileName: params.settings.sourceFileName } : {}),
    ...(params.settings.lastImportAt ? { lastImportAt: params.settings.lastImportAt } : {}),
    revalidationPending: params.needsRecheck,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, TEAMS_PATH);
  }
}

export async function applyHeadcountImport(params: {
  fileName: string;
  totalRows: number;
  eligibleRows: number;
  totalHeadcount: number;
  settings: ProgramSettings;
  updates: Array<{ team: TeamRecord; newHeadcount: number }>;
  newTeams: Array<{
    name: string;
    division: Division;
    group: string;
    headcount: number;
    sortOrder: number;
  }>;
}): Promise<void> {
  const now = new Date().toISOString();
  const safeFileName = clampText(params.fileName, SCHEMA_LIMITS.FILENAME_MAX) || 'HC_User.xlsx';
  const batch = writeBatch(db);

  for (const item of params.updates) {
    const newHeadcount = clampInt(item.newHeadcount, 0, SCHEMA_LIMITS.HEADCOUNT_MAX);
    const clampedCompleted = Math.min(item.team.completedCount, newHeadcount);
    batch.update(doc(db, TEAMS_PATH, item.team.id), {
      headcount: newHeadcount,
      completedCount: clampedCompleted,
      updatedAt: now,
    });
  }

  for (const nt of params.newTeams) {
    const name = clampText(nt.name, SCHEMA_LIMITS.TEAM_NAME_MAX);
    if (!name) continue;
    const teamId = `custom_${slugifyId(name)}_${Date.now().toString(36).slice(-4)}`;
    batch.set(doc(db, TEAMS_PATH, teamId), {
      name,
      division: nt.division,
      group:
        clampText(nt.group, SCHEMA_LIMITS.GROUP_MAX) ||
        (nt.division === 'IVI' ? 'LGEVH IVI Division' : 'LGEVH Business Management Department'),
      headcount: clampInt(nt.headcount, 0, SCHEMA_LIMITS.HEADCOUNT_MAX),
      completedCount: 0,
      reported: false,
      notes: `Added from ${safeFileName}`,
      sortOrder: clampInt(nt.sortOrder, 0, 10000),
      updatedAt: now,
    });
  }

  const matchedTeams = params.updates.length + params.newTeams.length;

  batch.update(doc(db, SETTINGS_PATH, PROGRAM_DOC_ID), {
    title: params.settings.title,
    subtitle: params.settings.subtitle,
    formulaNote: params.settings.formulaNote,
    seeded: params.settings.seeded,
    sourceFileName: safeFileName,
    lastImportAt: now,
    ...(params.settings.lastCatalogChangeAt ? { lastCatalogChangeAt: params.settings.lastCatalogChangeAt } : {}),
    revalidationPending: params.settings.revalidationPending,
    updatedAt: now,
  });

  const logId = `import_${Date.now()}`;
  batch.set(doc(db, IMPORT_LOGS_PATH, logId), {
    fileName: safeFileName,
    totalRows: clampInt(params.totalRows, 0, 500000),
    eligibleRows: clampInt(params.eligibleRows, 0, 500000),
    matchedTeams: clampInt(matchedTeams, 0, 10000),
    totalHeadcount: clampInt(params.totalHeadcount, 0, 500000),
    importedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, TEAMS_PATH);
  }
}
