import { useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  exportSampleTemplate,
  parseHeadcountWorkbook,
  type HeadcountParseResult,
} from '../lib/excelUtils';
import {
  DIVISION_GROUPS,
  ELIGIBLE_RANKS,
  type Division,
  type ImportLog,
  type TeamRecord,
} from '../types/dashboard';

interface ImportExcelModalProps {
  isOpen: boolean;
  teams: TeamRecord[];
  importLogs: ImportLog[];
  onClose: () => void;
  onApplyImport: (params: {
    fileName: string;
    totalRows: number;
    eligibleRows: number;
    totalHeadcount: number;
    updates: Array<{ team: TeamRecord; newHeadcount: number }>;
    newTeams: Array<{
      name: string;
      division: Division;
      group: string;
      headcount: number;
      sortOrder: number;
    }>;
  }) => Promise<void>;
}

interface UnmatchedConfig {
  action: 'skip' | 'map' | 'create';
  mapToTeamId: string;
  division: Division;
  group: string;
}

export function ImportExcelModal({
  isOpen,
  teams,
  importLogs,
  onClose,
  onApplyImport,
}: ImportExcelModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HeadcountParseResult | null>(null);
  const [unmatchedConfigs, setUnmatchedConfigs] = useState<Record<string, UnmatchedConfig>>({});

  const teamById = useMemo(() => {
    const map = new Map<string, TeamRecord>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  if (!isOpen) return null;

  const resetState = () => {
    setResult(null);
    setUnmatchedConfigs({});
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setParsing(true);
    try {
      const parsed = await parseHeadcountWorkbook(file, teams);
      setResult(parsed);

      const defaults: Record<string, UnmatchedConfig> = {};
      for (const entry of parsed.entries) {
        if (!entry.matchedTeamId) {
          defaults[entry.excelTeamName] = {
            action: 'skip',
            mapToTeamId: teams[0]?.id || '',
            division: entry.excelTeamName.toUpperCase().includes('IVI') ? 'IVI' : 'Common',
            group: entry.excelTeamName.toUpperCase().includes('IVI')
              ? 'LGEVH IVI Division'
              : 'LGEVH Business Management Department',
          };
        }
      }
      setUnmatchedConfigs(defaults);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
      setResult(null);
    } finally {
      setParsing(false);
    }
  };

  const handleApply = async () => {
    if (!result) return;
    setApplying(true);
    setError(null);
    try {
      const aggregated = new Map<string, number>();
      const newTeams: Array<{
        name: string;
        division: Division;
        group: string;
        headcount: number;
        sortOrder: number;
      }> = [];

      let nextSortOrder = teams.reduce((max, t) => Math.max(max, t.sortOrder), 0) + 1;

      for (const entry of result.entries) {
        if (entry.matchedTeamId) {
          aggregated.set(entry.matchedTeamId, (aggregated.get(entry.matchedTeamId) || 0) + entry.count);
        } else {
          const cfg = unmatchedConfigs[entry.excelTeamName];
          if (!cfg || cfg.action === 'skip') continue;
          if (cfg.action === 'map' && cfg.mapToTeamId) {
            aggregated.set(cfg.mapToTeamId, (aggregated.get(cfg.mapToTeamId) || 0) + entry.count);
          } else if (cfg.action === 'create') {
            newTeams.push({
              name: entry.excelTeamName,
              division: cfg.division,
              group: cfg.group,
              headcount: entry.count,
              sortOrder: nextSortOrder,
            });
            nextSortOrder += 1;
          }
        }
      }

      const updates: Array<{ team: TeamRecord; newHeadcount: number }> = [];
      for (const [teamId, newCount] of aggregated.entries()) {
        const team = teamById.get(teamId);
        if (team) {
          updates.push({ team, newHeadcount: newCount });
        }
      }

      // Compute resulting total headcount across tracked teams
      let totalHeadcount = 0;
      for (const team of teams) {
        totalHeadcount += aggregated.has(team.id) ? (aggregated.get(team.id) as number) : team.headcount;
      }
      for (const nt of newTeams) {
        totalHeadcount += nt.headcount;
      }

      if (updates.length === 0 && newTeams.length === 0) {
        setError('No matched teams or new teams selected to update.');
        setApplying(false);
        return;
      }

      await onApplyImport({
        fileName: result.fileName,
        totalRows: result.totalRows,
        eligibleRows: result.eligibleRows,
        totalHeadcount,
        updates,
        newTeams,
      });

      resetState();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply headcount import.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">Import HC User Spreadsheet</h3>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Files are parsed locally in your browser. Only aggregated team headcounts are saved to the cloud.
            </p>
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {!result && (
            <>
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                <FileSpreadsheet className="w-9 h-9 text-[#A50034] mx-auto mb-3" />
                <p className="text-sm font-semibold text-slate-900">
                  Upload HC User NOV.xlsx (or matching .xlsx / .csv)
                </p>
                <p className="mt-1.5 text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Filters rows where <span className="font-mono font-medium">Column W = Staff</span> and{' '}
                  <span className="font-mono font-medium">Column L</span> is in{' '}
                  {ELIGIBLE_RANKS.join(', ')}, grouped by team name in{' '}
                  <span className="font-mono font-medium">Column Y</span>.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => handleFileChange(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={parsing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#A50034] text-xs font-medium text-white hover:bg-[#8C002C] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {parsing ? 'Parsing...' : 'Select Excel / CSV File'}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSampleTemplate(teams)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Template
                  </button>
                </div>
              </div>

              {importLogs.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">Recent Import History</h4>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 font-semibold">File</th>
                          <th className="py-2 px-3 font-semibold text-right">Eligible</th>
                          <th className="py-2 px-3 font-semibold text-right">Matched</th>
                          <th className="py-2 px-3 font-semibold text-right">Total HC</th>
                          <th className="py-2 px-3 font-semibold text-right">Imported</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importLogs.slice(0, 5).map((log) => (
                          <tr key={log.id}>
                            <td className="py-2 px-3 font-medium text-slate-800 truncate max-w-[200px]">
                              {log.fileName}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                              {log.eligibleRows} / {log.totalRows}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                              {log.matchedTeams}
                            </td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                              {log.totalHeadcount}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-500 whitespace-nowrap">
                              {new Date(log.importedAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {result && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{result.fileName}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">
                    Sheet: {result.sheetName} · Columns {result.detectedColumns.colL} (Rank),{' '}
                    {result.detectedColumns.colW} (Type), {result.detectedColumns.colY} (Team)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={resetState}
                  className="text-indigo-600 hover:text-indigo-800 font-medium cursor-pointer"
                >
                  Choose another file
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-slate-500">Rows Scanned</p>
                  <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{result.totalRows}</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-slate-500">Eligible Staff</p>
                  <p className="mt-1 text-lg font-bold text-[#0D9488] tabular-nums">{result.eligibleRows}</p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-slate-500">Filtered Out (W / L)</p>
                  <p className="mt-1 text-lg font-bold text-slate-600 tabular-nums">
                    {result.skippedByW + result.skippedByL}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-slate-500">Teams Detected</p>
                  <p className="mt-1 text-lg font-bold text-[#6D5BD0] tabular-nums">{result.entries.length}</p>
                </div>
              </div>

              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Team Name (Column Y)</th>
                      <th className="py-2 px-3 font-semibold text-right">Current</th>
                      <th className="py-2 px-3 font-semibold text-right">Imported</th>
                      <th className="py-2 px-3 font-semibold text-right">Delta</th>
                      <th className="py-2 px-3 font-semibold">Mapping</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.entries.map((entry) => {
                      const matchedTeam = entry.matchedTeamId ? teamById.get(entry.matchedTeamId) : null;
                      const current = matchedTeam ? matchedTeam.headcount : 0;
                      const delta = matchedTeam ? entry.count - current : entry.count;
                      const cfg = unmatchedConfigs[entry.excelTeamName];

                      return (
                        <tr key={entry.excelTeamName}>
                          <td className="py-2 px-3 font-medium text-slate-900">{entry.excelTeamName}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                            {matchedTeam ? current : '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {entry.count}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono tabular-nums font-medium ${
                              delta > 0 ? 'text-teal-700' : delta < 0 ? 'text-amber-700' : 'text-slate-400'
                            }`}
                          >
                            {matchedTeam ? (delta > 0 ? `+${delta}` : delta) : `+${entry.count}`}
                          </td>
                          <td className="py-2 px-3">
                            {matchedTeam ? (
                              <span className="text-teal-700 font-medium">Matched ({matchedTeam.division})</span>
                            ) : (
                              cfg && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <select
                                    value={cfg.action}
                                    onChange={(e) => {
                                      const nextAction = e.target.value as UnmatchedConfig['action'];
                                      setUnmatchedConfigs((prev) => ({
                                        ...prev,
                                        [entry.excelTeamName]: { ...cfg, action: nextAction },
                                      }));
                                    }}
                                    className="px-2 py-1 rounded border border-slate-200 text-xs bg-white"
                                  >
                                    <option value="skip">Skip</option>
                                    <option value="map">Map to existing</option>
                                    <option value="create">Create new team</option>
                                  </select>
                                  {cfg.action === 'map' && (
                                    <select
                                      value={cfg.mapToTeamId}
                                      onChange={(e) => {
                                        setUnmatchedConfigs((prev) => ({
                                          ...prev,
                                          [entry.excelTeamName]: { ...cfg, mapToTeamId: e.target.value },
                                        }));
                                      }}
                                      className="px-2 py-1 rounded border border-slate-200 text-xs bg-white max-w-[140px]"
                                    >
                                      {teams.map((t) => (
                                        <option key={t.id} value={t.id}>
                                          {t.name}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                  {cfg.action === 'create' && (
                                    <select
                                      value={cfg.division}
                                      onChange={(e) => {
                                        const nextDiv = e.target.value as Division;
                                        setUnmatchedConfigs((prev) => ({
                                          ...prev,
                                          [entry.excelTeamName]: {
                                            ...cfg,
                                            division: nextDiv,
                                            group: DIVISION_GROUPS[nextDiv][0],
                                          },
                                        }));
                                      }}
                                      className="px-2 py-1 rounded border border-slate-200 text-xs bg-white"
                                    >
                                      <option value="IVI">IVI</option>
                                      <option value="Common">Common</option>
                                    </select>
                                  )}
                                </div>
                              )
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="text-[11.5px] text-slate-500">
                Note: If a team's imported headcount falls below its existing completed count, the completed count is
                automatically capped to the new headcount.
              </p>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50/50 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
          {result && (
            <button
              type="button"
              disabled={applying}
              onClick={handleApply}
              className="px-4 py-2 rounded-lg bg-[#A50034] text-xs font-medium text-white hover:bg-[#8C002C] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {applying ? 'Applying...' : 'Apply Headcount Update'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
