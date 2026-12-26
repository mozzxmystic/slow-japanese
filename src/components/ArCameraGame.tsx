import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  Camera,
  Pause,
  Play,
  RefreshCw,
  ScanLine,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { JlptLevel } from '../types/lms';
import { speakJapanese } from '../utils/japanese';

interface ArBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

interface ArItem {
  id: string;
  kanji: string;
  reading: string;
  romaji: string;
  meaning: string;
  jlpt: JlptLevel;
  exampleJa: string;
  exampleEn: string;
  box: ArBox;
}

interface SavedArWord {
  kanji: string;
  reading: string;
  romaji: string;
  meaning: string;
  jlpt: JlptLevel;
  exampleJa: string;
  exampleEn: string;
  savedAt: number;
}

const AR_STORAGE_KEY = 'nihongoflash_ar_collection_v1';
const LEVELS: JlptLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

function loadSavedWords(): SavedArWord[] {
  try {
    const raw = localStorage.getItem(AR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface ArCameraGameProps {
  isActive?: boolean;
  onLogStudyMinutes?: (mins: number) => void;
  layoutMode?: 'mobile' | 'desktop';
}

export const ArCameraGame: React.FC<ArCameraGameProps> = ({
  isActive = true,
  onLogStudyMinutes,
}) => {
  const [targetLevel, setTargetLevel] = useState<JlptLevel>('N5');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [stillFrameUrl, setStillFrameUrl] = useState<string | null>(null);
  const [autoMode, setAutoMode] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [items, setItems] = useState<ArItem[]>([]);
  const [sceneSummary, setSceneSummary] = useState<{ ja: string; en: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [savedWords, setSavedWords] = useState<SavedArWord[]>(() =>
    typeof window !== 'undefined' ? loadSavedWords() : []
  );
  const [showCollection, setShowCollection] = useState(false);
  const [scanCount, setScanCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(AR_STORAGE_KEY, JSON.stringify(savedWords));
    } catch {
      // ignore quota
    }
  }, [savedWords]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError('');
      setStillFrameUrl(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera not available in this browser. Upload a photo instead!');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Camera permission denied';
        setCameraError(
          /denied|notallowed/i.test(msg)
            ? 'Camera access denied. Allow camera permission in your browser, or use Upload Photo below.'
            : `Could not open camera (${msg}). You can still upload any photo!`
        );
      }
    },
    [stopCamera]
  );

  // Manage camera lifecycle cleanly with tab visibility
  useEffect(() => {
    if (isActive && !stillFrameUrl) {
      void startCamera(facingMode);
    } else {
      stopCamera();
      setAutoMode(false);
    }
    return () => {
      stopCamera();
    };
  }, [isActive, facingMode, stillFrameUrl, startCamera, stopCamera]);

  const runArScan = useCallback(
    async (dataUrl: string, mimeType = 'image/jpeg') => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setScanning(true);
      setScanError('');
      try {
        const res = await fetch('/api/ai/ar-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType,
            targetLevel,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'AR scan failed');
        }
        const detected: ArItem[] = Array.isArray(data.items) ? data.items : [];
        setItems(detected);
        setSceneSummary(
          data.sceneSummaryJa
            ? { ja: String(data.sceneSummaryJa), en: String(data.sceneSummaryEn || '') }
            : null
        );
        if (detected.length > 0 && !detected.some((d) => d.id === selectedId)) {
          setSelectedId(detected[0].id);
        }
        setScanCount((c) => c + 1);
        onLogStudyMinutes?.(1);
      } catch (err) {
        setScanError(err instanceof Error ? err.message : 'Scan error. Try again.');
      } finally {
        setScanning(false);
        inFlightRef.current = false;
      }
    },
    [onLogStudyMinutes, selectedId, targetLevel]
  );

  const captureAndScan = useCallback(
    async (freeze = false) => {
      if (stillFrameUrl) {
        await runArScan(stillFrameUrl, 'image/jpeg');
        return;
      }
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || !cameraReady || video.videoWidth === 0) return;

      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
      if (freeze) {
        setStillFrameUrl(dataUrl);
        stopCamera();
        setAutoMode(false);
      }
      await runArScan(dataUrl, 'image/jpeg');
    },
    [cameraReady, runArScan, stillFrameUrl, stopCamera]
  );

  // Live Auto-AR continuous scanning loop (every 3.8s when enabled)
  useEffect(() => {
    if (!autoMode || !isActive || !cameraReady || stillFrameUrl) return;
    const id = window.setInterval(() => {
      void captureAndScan(false);
    }, 3800);
    return () => window.clearInterval(id);
  }, [autoMode, isActive, cameraReady, stillFrameUrl, captureAndScan]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      if (!url) return;
      setAutoMode(false);
      setStillFrameUrl(url);
      stopCamera();
      setItems([]);
      setSelectedId(null);
      void runArScan(url, file.type || 'image/jpeg');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleSaveWord = (item: ArItem) => {
    setSavedWords((prev) => {
      const exists = prev.some((w) => w.kanji === item.kanji);
      if (exists) return prev.filter((w) => w.kanji !== item.kanji);
      return [
        {
          kanji: item.kanji,
          reading: item.reading,
          romaji: item.romaji,
          meaning: item.meaning,
          jlpt: item.jlpt,
          exampleJa: item.exampleJa,
          exampleEn: item.exampleEn,
          savedAt: Date.now(),
        },
        ...prev,
      ];
    });
  };

  const selectedItem = items.find((i) => i.id === selectedId) || null;
  const isSelectedSaved = Boolean(
    selectedItem && savedWords.some((w) => w.kanji === selectedItem.kanji)
  );

  return (
    <div className="space-y-3 pb-6">
      {/* Cyber-Yellow AR HUD Header */}
      <div className="rounded-3xl bg-[#11110E] border-2 border-zinc-950 p-3.5 text-white space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-extrabold text-[#FFD21E] uppercase tracking-widest flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>AR Japanese Lens · 拡張現実</span>
            </div>
            <h2 className="text-sm sm:text-base font-extrabold leading-tight">
              Point at anything to learn its Japanese!
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setShowCollection((v) => !v)}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1.5 shrink-0 ${
              showCollection
                ? 'bg-[#FFD21E] border-[#FFD21E] text-zinc-950'
                : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-[#FFD21E]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            <span>{savedWords.length}</span>
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setTargetLevel(lvl)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border ${
                  targetLevel === lvl
                    ? 'bg-[#FFD21E] border-[#FFD21E] text-zinc-950'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
          {scanCount > 0 && (
            <span className="text-[10px] font-mono text-zinc-400 shrink-0">
              {items.length} locked
            </span>
          )}
        </div>
      </div>

      {/* Saved AR Collection Panel */}
      {showCollection ? (
        <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-zinc-950">
              Saved AR Vocabulary ({savedWords.length})
            </h3>
            <button
              type="button"
              onClick={() => setShowCollection(false)}
              className="w-8 h-8 rounded-lg bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {savedWords.length === 0 ? (
            <div className="py-8 text-center text-xs font-semibold text-zinc-500">
              Scan objects with the AR Camera and bookmark words to build your real-world deck!
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto pr-0.5">
              {savedWords.map((w) => (
                <div
                  key={w.kanji}
                  className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="jp-font text-base font-extrabold text-zinc-950">
                        {w.kanji}
                      </span>
                      <span className="jp-font text-xs text-sky-700 font-bold">{w.reading}</span>
                      <span className="text-[10px] font-bold text-amber-700">{w.romaji}</span>
                    </div>
                    <div className="text-xs text-zinc-600 font-semibold">{w.meaning}</div>
                    {w.exampleJa && (
                      <div className="jp-font text-[11px] text-zinc-500 mt-0.5 truncate">
                        {w.exampleJa}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakJapanese(w.kanji)}
                      className="w-8 h-8 rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 flex items-center justify-center"
                      aria-label="Listen"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSavedWords((prev) => prev.filter((x) => x.kanji !== w.kanji))
                      }
                      className="w-8 h-8 rounded-xl bg-white border border-zinc-200 hover:border-rose-400 text-rose-600 flex items-center justify-center"
                      aria-label="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Live AR Viewport */}
          <div className="relative rounded-3xl overflow-hidden border-2 border-zinc-950 bg-zinc-950 aspect-[4/3] sm:aspect-[16/10] shadow-[0_6px_0_#18181B]">
            <canvas ref={canvasRef} className="hidden" />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileUpload}
              className="hidden"
            />

            {stillFrameUrl ? (
              <img
                src={stillFrameUrl}
                alt="Frozen AR frame"
                className="w-full h-full object-cover"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            )}

            {/* Cyber Viewfinder Corner Reticles */}
            <div className="pointer-events-none absolute inset-3">
              <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-[#FFD21E]/85 rounded-tl-md" />
              <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-[#FFD21E]/85 rounded-tr-md" />
              <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-[#FFD21E]/85 rounded-bl-md" />
              <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-[#FFD21E]/85 rounded-br-md" />
            </div>

            {/* Laser Scan Animation while Analyzing */}
            {scanning && (
              <div className="pointer-events-none absolute inset-0 bg-emerald-500/10">
                <div className="absolute inset-x-0 h-1 bg-[#FFD21E] shadow-[0_0_18px_4px_rgba(255,210,30,0.85)] animate-bounce top-1/2" />
                <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-zinc-950/85 border border-[#FFD21E] text-[#FFD21E] text-[10px] font-extrabold tracking-widest uppercase">
                  Scanning Space...
                </div>
              </div>
            )}

            {/* Real Spatial Floating AR Labels & Bounding Boxes */}
            {items.map((it) => {
              const isSelected = it.id === selectedId;
              const top = `${it.box.ymin / 10}%`;
              const left = `${it.box.xmin / 10}%`;
              const width = `${Math.max(8, (it.box.xmax - it.box.xmin) / 10)}%`;
              const height = `${Math.max(8, (it.box.ymax - it.box.ymin) / 10)}%`;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(it.id);
                    speakJapanese(it.kanji);
                  }}
                  style={{ top, left, width, height }}
                  className={`absolute text-left rounded-lg transition-all ${
                    isSelected
                      ? 'border-2 border-[#FFD21E] bg-[#FFD21E]/15 shadow-[0_0_16px_rgba(255,210,30,0.55)] z-20'
                      : 'border border-white/75 bg-black/10 hover:border-[#FFD21E] z-10'
                  }`}
                >
                  {/* Floating Label Anchored Above Box */}
                  <div
                    className={`absolute -top-9 left-0 whitespace-nowrap rounded-xl px-2 py-1 border shadow-md flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                        : 'bg-zinc-950/85 border-[#FFD21E]/70 text-white'
                    }`}
                  >
                    <span className="jp-font text-xs font-extrabold leading-none">
                      {it.kanji}
                    </span>
                    <span
                      className={`text-[9px] font-bold leading-none ${
                        isSelected ? 'text-zinc-800' : 'text-[#FFD21E]'
                      }`}
                    >
                      {it.meaning}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Scene Summary Banner */}
            {sceneSummary && !scanning && (
              <button
                type="button"
                onClick={() => speakJapanese(sceneSummary.ja)}
                className="absolute bottom-2.5 inset-x-3 rounded-xl bg-zinc-950/80 backdrop-blur-xs border border-white/15 px-3 py-1.5 text-left flex items-center justify-between gap-2 text-white"
              >
                <div className="min-w-0">
                  <div className="jp-font text-xs font-bold truncate">{sceneSummary.ja}</div>
                  {sceneSummary.en && (
                    <div className="text-[10px] text-zinc-300 truncate">{sceneSummary.en}</div>
                  )}
                </div>
                <Volume2 className="w-4 h-4 text-[#FFD21E] shrink-0" />
              </button>
            )}

            {/* Empty Camera Fallback Prompt */}
            {!cameraReady && !stillFrameUrl && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center text-white bg-zinc-950/90 space-y-3">
                <Camera className="w-10 h-10 text-[#FFD21E]" />
                <div className="text-xs font-bold max-w-xs leading-relaxed text-zinc-200">
                  {cameraError || 'Starting live AR camera...'}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void startCamera(facingMode)}
                    className="px-3.5 py-2 rounded-xl bg-[#FFD21E] text-zinc-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2 rounded-xl bg-zinc-800 border border-zinc-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Photo</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* AR Action Bar */}
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              disabled={scanning || (!cameraReady && !stillFrameUrl)}
              onClick={() => void captureAndScan(false)}
              className="col-span-2 min-h-[48px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 disabled:bg-zinc-200 disabled:text-zinc-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 active:translate-y-[1px]"
            >
              <ScanLine className="w-4 h-4" />
              <span>{scanning ? 'Scanning...' : stillFrameUrl ? 'Re-scan Photo' : 'Scan AR Now'}</span>
            </button>

            <button
              type="button"
              disabled={!cameraReady || Boolean(stillFrameUrl)}
              onClick={() => setAutoMode((v) => !v)}
              className={`min-h-[48px] rounded-2xl border-2 border-b-4 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 active:translate-y-[1px] ${
                autoMode
                  ? 'bg-emerald-500 border-emerald-900 text-white'
                  : 'bg-white border-zinc-300 text-zinc-800 hover:border-zinc-950 disabled:opacity-45'
              }`}
            >
              {autoMode ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoMode ? 'Auto ON' : 'Auto AR'}</span>
            </button>

            {stillFrameUrl ? (
              <button
                type="button"
                onClick={() => {
                  setStillFrameUrl(null);
                  setItems([]);
                  setSelectedId(null);
                  setSceneSummary(null);
                }}
                className="min-h-[48px] rounded-2xl bg-zinc-950 border-2 border-zinc-950 text-[#FFD21E] text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Live</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                className="min-h-[48px] rounded-2xl bg-white border-2 border-zinc-300 hover:border-zinc-950 text-zinc-800 text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                title="Flip camera"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Flip</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-[11px] font-bold text-zinc-600 hover:text-zinc-950 underline inline-flex items-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Scan from gallery / photo</span>
            </button>
            {cameraReady && !stillFrameUrl && (
              <button
                type="button"
                onClick={() => void captureAndScan(true)}
                className="text-[11px] font-bold text-amber-800 hover:text-zinc-950 underline"
              >
                Freeze &amp; lock frame
              </button>
            )}
          </div>

          {scanError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{scanError}</span>
            </div>
          )}

          {/* Selected AR Object Inspector Card */}
          {selectedItem && (
            <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 space-y-2.5 shadow-[0_4px_0_#18181B]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="jp-font text-2xl font-extrabold text-zinc-950 leading-none">
                      {selectedItem.kanji}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-zinc-950 text-[#FFD21E] text-[10px] font-extrabold">
                      {selectedItem.jlpt}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="jp-font text-xs font-extrabold text-sky-700">
                      {selectedItem.reading}
                    </span>
                    <span className="text-xs font-bold text-amber-700">{selectedItem.romaji}</span>
                  </div>
                  <div className="text-sm font-extrabold text-zinc-800 mt-0.5">
                    {selectedItem.meaning}
                  </div>
                </div>

                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => speakJapanese(selectedItem.kanji)}
                    className="w-10 h-10 rounded-xl bg-[#FFD21E] border-2 border-zinc-950 text-zinc-950 flex items-center justify-center"
                    aria-label="Pronounce word"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSaveWord(selectedItem)}
                    className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center ${
                      isSelectedSaved
                        ? 'bg-emerald-500 border-emerald-800 text-white'
                        : 'bg-zinc-100 border-zinc-300 text-zinc-700 hover:border-zinc-950'
                    }`}
                    aria-label="Save word"
                  >
                    {isSelectedSaved ? (
                      <BookmarkCheck className="w-4 h-4" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {selectedItem.exampleJa && (
                <button
                  type="button"
                  onClick={() => speakJapanese(selectedItem.exampleJa)}
                  className="w-full text-left rounded-2xl bg-[#FFFDF2] border border-zinc-200 hover:border-zinc-950 p-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="jp-font text-xs font-extrabold text-zinc-950">
                      {selectedItem.exampleJa}
                    </div>
                    <div className="text-[11px] text-zinc-600">{selectedItem.exampleEn}</div>
                  </div>
                  <Volume2 className="w-4 h-4 text-zinc-500 shrink-0" />
                </button>
              )}

              {items.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-1">
                  {items.map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(it.id);
                        speakJapanese(it.kanji);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                        it.id === selectedId
                          ? 'bg-zinc-950 border-zinc-950 text-[#FFD21E]'
                          : 'bg-zinc-100 border-zinc-200 text-zinc-700'
                      }`}
                    >
                      <span className="jp-font">{it.kanji}</span> · {it.meaning}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
