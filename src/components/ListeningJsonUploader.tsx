import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileCode2,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ListeningQuestion } from '../data/jlptListeningBank';
import {
  SAMPLE_LISTENING_JSON,
  SECTION_LABELS,
  formatListeningFileName,
  parseListeningImport,
} from '../utils/listeningImport';

interface ListeningJsonUploaderProps {
  customQuestions: ListeningQuestion[];
  onImport: (incoming: ListeningQuestion[]) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

const GEMINI_SCHEMA_PROMPT = `Generate JLPT Choukai listening questions as a valid JSON array only (no extra prose).
Use these exact section keys in official order:
- N5/N4: mondai 1 "kadai_rikai", 2 "pointo_rikai", 3 "hatsuwa_hyougen", 4 "sokuji_outou"
- N3: mondai 1 "kadai_rikai", 2 "pointo_rikai", 3 "gaiyou_rikai", 4 "hatsuwa_hyougen", 5 "sokuji_outou"
- N2/N1: mondai 1 "kadai_rikai", 2 "pointo_rikai", 3 "gaiyou_rikai", 4 "sokuji_outou", 5 "tougou_rikai"

Each object:
- "id": unique string (e.g. "n4.kadai.party_001")
- "level": "N5" | "N4" | "N3" | "N2" | "N1"
- "mondai": 1..5
- "section": one of the keys above
- "lines": [{ "speaker": "F" | "M" | "N", "ja": "...", "en": "..." }]
- "question_ja": closing question in Japanese (optional for sokuji_outou)
- Options (pick ONE format):
  * "options": [{ "id": "a", "label": "...", "svg": "<svg viewBox='0 0 64 64'>...</svg>" }] + "answer_id" (4 pictures for kadai_rikai)
  * "options": ["...", "...", "...", "..."] + "answerIndex": 0..3 (text choices for pointo_rikai / kadai_rikai / tougou_rikai)
  * "audio_options": ["...", "...", "..."] + "answerIndex": 0..2 (audio-only choices for hatsuwa_hyougen / sokuji_outou / gaiyou_rikai)
- Optional "situation_svg": "<svg viewBox='0 0 240 160'>...</svg>" for hatsuwa_hyougen (single image with arrow)
- "explanation_id": short explanation`;

export const ListeningJsonUploader: React.FC<ListeningJsonUploaderProps> = ({
  customQuestions,
  onImport,
  onDelete,
  onClearAll,
  onClose,
}) => {
  const [rawText, setRawText] = useState('');
  const [originalFileName, setOriginalFileName] = useState<string | undefined>(undefined);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [renameBadge, setRenameBadge] = useState<{ from: string; to: string } | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [isAutoFormatting, setIsAutoFormatting] = useState(false);
  const [levelHint, setLevelHint] = useState<'AUTO' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1'>('AUTO');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const runImport = (text: string, fileName?: string) => {
    setNotice('');
    setRenameBadge(null);
    const result = parseListeningImport(text, {
      existingIds: customQuestions.map((q) => q.id),
      originalFileName: fileName,
    });
    setErrors(result.errors);
    if (result.questions.length > 0) {
      onImport(result.questions);
      const idNote =
        result.renamedIdsCount > 0
          ? ` (${result.renamedIdsCount} ID auto-formatted)`
          : '';
      if (fileName) {
        setRenameBadge({ from: fileName, to: result.formattedFileName });
        setNotice(
          `Saved ${result.questions.length} question${result.questions.length === 1 ? '' : 's'} as ${result.formattedFileName}${idNote}.`
        );
      } else {
        setNotice(
          `Saved ${result.questions.length} question${result.questions.length === 1 ? '' : 's'} as ${result.formattedFileName}${idNote}.`
        );
      }
      if (result.errors.length === 0) {
        setRawText('');
        setOriginalFileName(undefined);
      }
    }
  };

  const runSmartAutoFormat = async (inputText: string, fileName?: string) => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setErrors([]);
    setNotice('');
    setRenameBadge(null);
    setIsAutoFormatting(true);
    try {
      const res = await fetch('/api/tts/auto-format', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: trimmed,
          levelHint: levelHint === 'AUTO' ? '' : levelHint,
        }),
      });
      const data = (await res.json()) as { questions?: unknown[]; error?: string };
      if (!res.ok) {
        setErrors([data?.error || `Auto-format failed (HTTP ${res.status}).`]);
        setRawText(inputText);
        return;
      }
      const list = Array.isArray(data?.questions) ? data.questions : [];
      if (list.length === 0) {
        setErrors(['Auto-formatter could not find any listening questions in that input.']);
        setRawText(inputText);
        return;
      }
      const formattedJson = JSON.stringify(list, null, 2);
      const check = parseListeningImport(formattedJson, {
        existingIds: customQuestions.map((q) => q.id),
        originalFileName: fileName,
      });
      runImport(formattedJson, fileName);
      if (check.errors.length > 0 || check.questions.length === 0) {
        setRawText(formattedJson);
      }
    } catch {
      setErrors(['Network error while contacting the auto-formatter. Please try again.']);
      setRawText(inputText);
    } finally {
      setIsAutoFormatting(false);
    }
  };

  const handleValidateAndImport = () => {
    runImport(rawText, originalFileName);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setOriginalFileName(file.name);
      // Fast local parse handles standard JSON, JLPTSuccess, Open-JLPT, BSD, and F:/M: scripts
      const check = parseListeningImport(content, {
        existingIds: customQuestions.map((q) => q.id),
        originalFileName: file.name,
      });
      if (check.questions.length > 0) {
        runImport(content, file.name);
        if (check.errors.length > 0) {
          setRawText(content);
        }
        return;
      }
      // Unrecognized layout? Keep visible and run Smart Auto-Format automatically
      setRawText(content);
      if (content.trim().length > 0 && content.trim().length <= 40000) {
        void runSmartAutoFormat(content, file.name);
      } else {
        setErrors(check.errors);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(GEMINI_SCHEMA_PROMPT);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setNotice('Could not copy automatically — select the text manually.');
    }
  };

  const handleExport = () => {
    const outName = formatListeningFileName(customQuestions);
    const blob = new Blob([JSON.stringify(customQuestions, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = outName;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-3xl border border-zinc-200 p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-sm font-bold text-zinc-900">
            <FileCode2 className="w-4 h-4 text-amber-600" />
            <span>Listening JSON Importer</span>
          </div>
          <p className="text-xs text-zinc-500">
            Upload or paste any <code className="font-mono">.json</code>/<code className="font-mono">.txt</code>, <code className="font-mono">F:/M:</code> script, JLPTSuccess, Open-JLPT, or raw notes — auto-formatted and renamed locally.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100"
          aria-label="Close importer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setRawText(SAMPLE_LISTENING_JSON);
            setErrors([]);
            setNotice('Loaded sample (N4 Kadai SVG + Sokuji audio choices).');
          }}
          className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-semibold"
        >
          Load Sample
        </button>
        <button
          type="button"
          onClick={handleCopyPrompt}
          className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-1.5"
        >
          <ClipboardCopy className="w-3.5 h-3.5" />
          <span>{copiedPrompt ? 'Copied!' : 'Copy Format Prompt'}</span>
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={isAutoFormatting}
          className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 text-zinc-800 text-xs font-semibold flex items-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload File</span>
        </button>
        <select
          value={levelHint}
          onChange={(e) => setLevelHint(e.target.value as 'AUTO' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1')}
          className="px-2.5 py-1.5 rounded-xl bg-zinc-100 text-zinc-800 text-xs font-semibold border border-zinc-200 focus:outline-none focus:ring-2 focus:ring-amber-400"
          aria-label="Level hint for auto-formatter"
        >
          <option value="AUTO">Level: Auto</option>
          <option value="N5">Level: N5</option>
          <option value="N4">Level: N4</option>
          <option value="N3">Level: N3</option>
          <option value="N2">Level: N2</option>
          <option value="N1">Level: N1</option>
        </select>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.txt,.md,application/json,text/plain"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      <textarea
        value={rawText}
        onChange={(e) => setRawText(e.target.value)}
        placeholder='Paste JSON array here, e.g. [{ "id": "n4.kadai.001", "level": "N4", "mondai": 1, "section": "kadai_rikai", "lines": [...], "options": [...], "answer_id": "..." }]'
        rows={8}
        spellCheck={false}
        className="w-full rounded-2xl border border-zinc-200 bg-[#FAF9F5] p-3 font-mono text-xs text-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
      />

      {errors.length > 0 && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 space-y-1">
          <div className="text-xs font-bold text-rose-800">Fix these issues:</div>
          {errors.slice(0, 8).map((err, i) => (
            <div key={i} className="text-[11px] text-rose-700">
              • {err}
            </div>
          ))}
        </div>
      )}

      {notice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800 space-y-1">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          {renameBadge && (
            <div className="pl-5 font-mono text-[11px] text-emerald-900">
              <span className="line-through opacity-70">{renameBadge.from}</span>
              <span className="mx-1.5">→</span>
              <span className="font-bold">{renameBadge.to}</span>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
        >
          Done
        </button>
        <button
          type="button"
          onClick={() => void runSmartAutoFormat(rawText, originalFileName)}
          disabled={!rawText.trim() || isAutoFormatting}
          className="px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5"
        >
          {isAutoFormatting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 text-[#FFD21E]" />
          )}
          <span>{isAutoFormatting ? 'Formatting...' : 'Smart Auto-Format'}</span>
        </button>
        <button
          type="button"
          onClick={handleValidateAndImport}
          disabled={!rawText.trim() || isAutoFormatting}
          className="px-5 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 disabled:opacity-45 text-zinc-950 text-xs font-bold"
        >
          Save Questions
        </button>
      </div>

      {/* Saved Custom Questions List */}
      {customQuestions.length > 0 && (
        <div className="pt-3 border-t border-zinc-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-zinc-800">
              Your Saved Questions ({customQuestions.length})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 text-[11px] font-semibold flex items-center gap-1"
              >
                <Download className="w-3 h-3" />
                <span>Export</span>
              </button>
              <button
                type="button"
                onClick={onClearAll}
                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {customQuestions.map((cq) => (
              <div
                key={cq.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF9F5] border border-zinc-200 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="truncate">
                    <span className="font-mono font-bold text-amber-800 mr-1.5">{cq.level}</span>
                    {cq.section && (
                      <span className="text-zinc-500 mr-1.5">
                        {cq.mondai ? `M${cq.mondai} · ` : ''}
                        {SECTION_LABELS[cq.section].short} ·
                      </span>
                    )}
                    <span className="font-semibold text-zinc-900 jp-font">
                      {cq.questionJa || cq.audioLines[0]?.ja || cq.id}
                    </span>
                  </div>
                  <div className="truncate font-mono text-[10px] text-zinc-500">
                    <span>{cq.id}</span>
                    {cq.sourceFile && (
                      <span className="ml-2 text-amber-700">· {cq.sourceFile}</span>
                    )}
                    {cq.originalFile && cq.originalFile !== cq.sourceFile && (
                      <span className="ml-1 opacity-70">(from {cq.originalFile})</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDelete(cq.id)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                  aria-label={`Delete ${cq.id}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
