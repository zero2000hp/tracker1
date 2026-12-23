import { useEffect, useRef, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  buildClipboardTsv,
  parsePastedExcelTsv,
  type PastedExcelParseResult,
} from '../lib/excelUtils';
import type { TeamRecord } from '../types/dashboard';

interface ClipboardExcelModalProps {
  isOpen: boolean;
  mode: 'copy' | 'paste';
  teams: TeamRecord[];
  onClose: () => void;
  onApplyPaste: (
    changes: Array<{ team: TeamRecord; newHeadcount: number; newCompletedCount: number }>,
    skippedMissing: number
  ) => Promise<void>;
}

export function ClipboardExcelModal({
  isOpen,
  mode,
  teams,
  onClose,
  onApplyPaste,
}: ClipboardExcelModalProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);
  const [applying, setApplying] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [parsedPreview, setParsedPreview] = useState<PastedExcelParseResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    setResultMsg(null);
    setParsedPreview(null);
    if (mode === 'copy') {
      setText(buildClipboardTsv(teams));
    } else {
      setText('');
    }
    window.setTimeout(() => {
      textareaRef.current?.focus();
      if (mode === 'copy') textareaRef.current?.select();
    }, 40);
  }, [isOpen, mode, teams]);

  if (!isOpen) return null;

  const handleSelectAll = () => {
    textareaRef.current?.focus();
    textareaRef.current?.select();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setResultMsg(`Copied ${teams.length} teams. Paste into Excel cell A1.`);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      handleSelectAll();
      setResultMsg('Clipboard access blocked. Press Ctrl+C on the selected text.');
    }
  };

  const handlePreviewOrApply = async () => {
    const parsed = parsePastedExcelTsv(text, teams);
    if (parsed.error) {
      setParsedPreview(null);
      setResultMsg(parsed.error);
      return;
    }

    if (!parsedPreview) {
      setParsedPreview(parsed);
      setResultMsg(
        `Ready to update ${parsed.changes.length} teams. ${parsed.skippedMissing} unmatched rows will be skipped. Click "Confirm & Apply" to save.`
      );
      return;
    }

    setApplying(true);
    try {
      await onApplyPaste(parsed.changes, parsed.skippedMissing);
      setParsedPreview(null);
      setResultMsg(
        `Updated ${parsed.changes.length} teams; skipped ${parsed.skippedMissing} unmatched rows.`
      );
      onClose();
    } catch (err) {
      setResultMsg(err instanceof Error ? err.message : 'Failed to apply pasted updates.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="text-[15px] font-semibold text-slate-900">
              {mode === 'copy' ? 'Copy Progress to Excel' : 'Paste Updated Excel Data'}
            </h3>
            <p className="mt-0.5 text-[12px] text-slate-500">
              {mode === 'copy'
                ? 'Click Copy or press Ctrl+C on the selected text, then paste into Excel cell A1.'
                : 'Copy the Excel table including headers (Team / Part, Headcount, Fully trained), paste below, then Apply Changes.'}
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

        <div className="p-5 space-y-3">
          <textarea
            ref={textareaRef}
            value={text}
            readOnly={mode === 'copy'}
            onChange={(e) => {
              setText(e.target.value);
              setParsedPreview(null);
              setResultMsg(null);
            }}
            placeholder={
              mode === 'paste'
                ? 'Team / Part\tDivision\tHeadcount\tFully trained\nLGEVH Accounting Team\tCommon\t15\t12'
                : ''
            }
            aria-label="Excel clipboard text"
            className="w-full h-48 font-mono text-[12px] leading-relaxed p-3 rounded-lg border border-slate-300 bg-slate-50/50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400"
          />

          {resultMsg && (
            <p
              aria-live="polite"
              className={`text-xs font-medium rounded-lg px-3 py-2 border ${
                resultMsg.startsWith('No changes') ||
                resultMsg.startsWith('Required') ||
                resultMsg.startsWith('Paste a') ||
                resultMsg.startsWith('No matching')
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-teal-50 text-teal-800 border-teal-200'
              }`}
            >
              {resultMsg}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50/60">
          <button
            type="button"
            onClick={handleSelectAll}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Select All
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Close
            </button>

            {mode === 'copy' ? (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#A50034] text-xs font-medium text-white hover:bg-[#8C002C] transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy to Clipboard'}
              </button>
            ) : (
              <button
                type="button"
                disabled={applying}
                onClick={handlePreviewOrApply}
                className="px-4 py-2 rounded-lg bg-[#A50034] text-xs font-medium text-white hover:bg-[#8C002C] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {applying
                  ? 'Applying...'
                  : parsedPreview
                  ? `Confirm & Apply (${parsedPreview.changes.length})`
                  : 'Apply Changes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
