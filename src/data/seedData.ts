import {
  getDivisionFromGroup,
  shortTeamName,
  type LessonRecord,
  type ProgramSettings,
  type TeamRecord,
} from '../types/dashboard';

export const DEFAULT_FORMULA_NOTE =
  'Completion rate = employees who completed every Available lesson ÷ total eligible staff × 100%. Headcounts are based on HC User NOV.xlsx, matching team names in column Y, with column W = Staff and column L restricted to Staff, Expert, Assistant manager, Manager, and Senior Manager. Update the completion count when you change lesson availability; historical counts are not automatically revalidated.';

export function buildDefaultSettings(): ProgramSettings {
  const now = new Date().toISOString();
  return {
    title: 'AX Copilot Training Progress',
    subtitle: 'LGEVH | Team-level people completion monitoring',
    formulaNote: DEFAULT_FORMULA_NOTE,
    seeded: true,
    sourceFileName: 'HC User NOV.xlsx',
    revalidationPending: false,
    updatedAt: now,
  };
}

const EXACT_GROUPS = [
  'LGEVH Business Management Department',
  'LGEVH HR/Supporting Department',
  'LGEVH IVI Division',
  'LGEVH IVI PE Team',
  'LGEVH Innovation Team',
  'LGEVH SHEE Team',
] as const;

const EXACT_SEED: Array<[string, string[]]> = [
  [
    'LGEVH Business Management Department',
    [
      'LGEVH Accounting Team',
      'LGEVH Business Planning Team',
      'LGEVH IT/Security Team',
      'LGEVH EXIM Management Part',
      'LGEVH General Procurement Part',
      'LGEVH Logistics Part',
    ],
  ],
  [
    'LGEVH HR/Supporting Department',
    [
      'LGEVH EA/GA Team',
      'LGEVH HR Development Team',
      'LGEVH HR Management Team',
    ],
  ],
  [
    'LGEVH IVI Division',
    [
      'LGEVH IVI Limit Breakthrough Task Team',
      'LGEVH IVI LQC Team',
      'LGEVH IVI Manufacturing Team',
      'LGEVH IVI Customer Audit Management Team',
      'LGEVH IVI OQA Team',
      'LGEVH IVI QA CS Team',
      'LGEVH IVI SQA Team',
      'LGEVH Element Technology Team',
      'LGEVH IVI LD Team 1',
      'LGEVH IVI LD Team 2',
      'LGEVH IVI Material Management Team',
      'LGEVH IVI Material Purchasing Team',
      'LGEVH IVI PD Team',
      'LGEVH IVI Procurement Team',
      'LGEVH IVI SCM Team',
    ],
  ],
  ['LGEVH IVI PE Team', ['LGEVH IVI PE Team']],
  ['LGEVH Innovation Team', ['LGEVH Innovation Team']],
  ['LGEVH SHEE Team', ['LGEVH SHEE Team']],
];

const EXACT_HC_MAP: Record<string, number> = {
  'Accounting Team': 15,
  'Business Planning Team': 15,
  'IT/Security Team': 26,
  'EXIM Management Part': 6,
  'General Procurement Part': 5,
  'Logistics Part': 10,
  'EA/GA Team': 10,
  'HR Development Team': 8,
  'HR Management Team': 6,
  'IVI Limit Breakthrough Task Team': 7,
  'IVI LQC Team': 15,
  'IVI Manufacturing Team': 23,
  'IVI Customer Audit Management Team': 17,
  'IVI OQA Team': 12,
  'IVI QA CS Team': 15,
  'IVI SQA Team': 17,
  'Element Technology Team': 16,
  'IVI LD Team 1': 22,
  'IVI LD Team 2': 17,
  'IVI Material Management Team': 15,
  'IVI Material Purchasing Team': 15,
  'IVI PD Team': 17,
  'IVI Procurement Team': 23,
  'IVI SCM Team': 15,
  'IVI PE Team': 20,
  'Innovation Team': 6,
  'SHEE Team': 11,
};

// Exact 27 teams from original HTML (Common: 11 teams / 118 staff, IVI: 16 teams / 266 staff, Total: 384 staff)
export function buildSeedTeams(): TeamRecord[] {
  const now = new Date().toISOString();
  let order = 1;
  const result: TeamRecord[] = [];

  for (const [group, names] of EXACT_SEED) {
    const groupIdx = EXACT_GROUPS.indexOf(group as (typeof EXACT_GROUPS)[number]);
    const division = getDivisionFromGroup(group);
    names.forEach((name, i) => {
      result.push({
        id: `org${groupIdx}_${i}`,
        name,
        division,
        group,
        headcount: EXACT_HC_MAP[shortTeamName(name)] || 0,
        completedCount: 0,
        reported: false,
        notes: '',
        sortOrder: order,
        updatedAt: now,
      });
      order += 1;
    });
  }

  return result;
}

const EXACT_LESSON_TITLES = [
  'Data Protection — Your Data Isn’t Used for Training',
  'File Storage — Where Chat Files and Team Files Are Stored',
  'How Copilot Works — What Copilot Uses to Answer Your Prompt',
  'Writing Good Prompts — GCSE',
  'Chats and Team Channels — What Goes Where',
  'Meeting Setup — Transcripts, Recording, and Facilitator',
  'Catching Up on Meetings — The Recap Tab and Pre-Meeting Briefings',
  'Checking Sources — For Reference vs. Confirmed',
  'Pages — Turn Chat Answers into Documents You Edit Together',
  'Agent Basics — What They Are, Where to Open Them, When to Use Them',
  'Agent Builder — Build an Agent for Your Work',
  'Instructions and Memory — Set Up Your Copilot',
  'Copilot in Outlook — Start Your Day with Email and Calendar',
  'Copilot in Teams — Catch Up on Chats and Channels',
  'Copilot in Word — Draft from Your Files and Revise',
  'Copilot in Excel ① — Clean Your Data, Spot Unusual Numbers, and Try Your First Skill',
  'Copilot in Excel ② — Charts and Dashboards, with Team Standards as Rules',
  'Copilot in PowerPoint ① — Draft Slides from a Word Report and Excel Charts',
  'Copilot in PowerPoint ② — Company Templates, Brand Kits, and Skills for Repeated Work',
  'Projects — Bring Scattered Files Together and Reuse Them Next Month',
  'Workspaces — Work as a Team from the Same Files and Standards',
  'Excel in Depth ① — Set Your Criteria and Review the Plan First',
  'Excel in Depth ② — Look Ahead to Next Quarter with Formulas',
  'Microsoft Agents — Start with Researcher and Analyst',
  'Handing Work to Agents — Break It Down, Delegate, Review, Confirm',
  'Agent Builder in Depth ① — A Review Agent for Your Reports',
  'Agent Builder in Depth ② — A Team FAQ Agent Grounded in Policy Documents',
  'Copilot Studio ① — The Building Blocks, Seen Through a Proposal Agent',
  'Copilot Studio ② — A Weekly Reporting Agent That Runs on Schedule',
  'Real-World Examples — How Our Teams Use Copilot',
];

const SECTION_MODULES = ['Basics', 'Applications', 'Advanced'] as const;

// Exact 30 EP lessons from original HTML (EP 01–09 Available, EP 10–30 Coming soon)
export function buildSeedLessons(): LessonRecord[] {
  const now = new Date().toISOString();
  return EXACT_LESSON_TITLES.map((title, idx) => ({
    id: `lesson_${String(idx + 1).padStart(2, '0')}`,
    code: `EP ${String(idx + 1).padStart(2, '0')}`.replace(' ', '_'),
    title,
    module: SECTION_MODULES[Math.floor(idx / 10)],
    durationMinutes: 20,
    available: idx < 9,
    description: '',
    sortOrder: idx + 1,
    updatedAt: now,
  }));
}

export function formatLessonCode(code: string): string {
  return code.replace(/^EP_/i, 'EP ');
}
