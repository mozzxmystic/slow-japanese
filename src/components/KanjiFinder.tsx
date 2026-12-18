import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eraser,
  ExternalLink,
  ImagePlus,
  Loader2,
  PenTool,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { openSourceApi } from '../services/openSourceApi';
import type {
  JlptLevel,
  KanjiEntry,
  KanjiFinderCandidate,
  KanjiFinderResponse,
} from '../types/lms';
import { speakJapanese } from '../utils/japanese';

interface KanjiFinderProps {
  masteredKanji: string[];
  onToggleMastered: (kanji: string, level: JlptLevel) => void;
  onPracticeStroke: (kanji: string) => void;
  onOpenInLibrary?: (kanji: string, level?: JlptLevel | null) => void;
  initialMode?: 'photo' | 'draw';
  layoutMode?: 'mobile' | 'desktop';
}

interface DrawPoint {
  x: number;
  y: number;
}

async function compressImageFileToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: dataUrl, mimeType: file.type || 'image/jpeg', previewUrl: dataUrl });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outUrl = canvas.toDataURL('image/jpeg', 0.86);
        resolve({ base64: outUrl, mimeType: 'image/jpeg', previewUrl: outUrl });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const KanjiFinder: React.FC<KanjiFinderProps> = ({
  masteredKanji,
  onToggleMastered,
  onPracticeStroke,
  onOpenInLibrary,
  initialMode = 'photo',
  layoutMode = 'desktop',
}) => {
  const isMobile = layoutMode === 'mobile';
  const [finderMode, setFinderMode] = useState<'photo' | 'draw'>(initialMode);

  // Photo Snapshot state
  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [photoPayload, setPhotoPayload] = useState<{ base64: string; mimeType: string } | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Handwriting Draw Canvas state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<DrawPoint[][]>([]);
  const activeStrokeRef = useRef<DrawPoint[]>([]);
  const isDrawingRef = useRef(false);

  // AI Recognition + KanjiAPI lookup state
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<KanjiFinderResponse | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<KanjiFinderCandidate | null>(null);
  const [kanjiDetail, setKanjiDetail] = useState<KanjiEntry | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    setFinderMode(initialMode);
  }, [initialMode]);

  // Redraw strokes onto crisp 300x300 canvas
  const renderCanvas = (strokeList: DrawPoint[][], liveStroke?: DrawPoint[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawPath = (pts: DrawPoint[]) => {
      if (!pts.length) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.1, pts[0].y + 0.1);
      } else {
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
      }
      ctx.stroke();
    };

    strokeList.forEach(drawPath);
    if (liveStroke?.length) drawPath(liveStroke);
  };

  useEffect(() => {
    if (finderMode === 'draw') {
      renderCanvas(strokes);
    }
  }, [finderMode, strokes]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): DrawPoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    activeStrokeRef.current = [pt];
    renderCanvas(strokes, activeStrokeRef.current);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getCanvasPoint(e);
    activeStrokeRef.current = [...activeStrokeRef.current, pt];
    renderCanvas(strokes, activeStrokeRef.current);
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeStrokeRef.current.length) {
      const next = [...strokes, activeStrokeRef.current];
      activeStrokeRef.current = [];
      setStrokes(next);
    }
  };

  const loadCandidateDetail = async (cand: KanjiFinderCandidate) => {
    setSelectedCandidate(cand);
    setDetailLoading(true);
    setKanjiDetail(null);
    try {
      const detail = await openSourceApi.getKanjiDetail(cand.kanji, cand.jlptLevel || undefined);
      setKanjiDetail(detail);
      speakJapanese(
        detail.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
          detail.onReadings[0]?.kana ||
          detail.kanji
      );
    } catch {
      setKanjiDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const runFinderRequest = async (mode: 'photo' | 'draw', base64: string, mimeType: string) => {
    setSearching(true);
    setErrorMsg('');
    setResult(null);
    setSelectedCandidate(null);
    setKanjiDetail(null);
    try {
      const res = await openSourceApi.findKanjiFromImage(mode, base64, mimeType);
      setResult(res);
      if (res.candidates.length > 0) {
        await loadCandidateDetail(res.candidates[0]);
      } else {
        setErrorMsg(
          mode === 'photo'
            ? 'No clear Japanese kanji was detected in this image. Try cropping closer to the text.'
            : 'No clear kanji match found. Try drawing larger strokes in the center.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Kanji Finder request failed.');
    } finally {
      setSearching(false);
    }
  };

  const handlePhotoChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { base64, mimeType, previewUrl } = await compressImageFileToBase64(file);
      setPhotoPreview(previewUrl);
      setPhotoPayload({ base64, mimeType });
      await runFinderRequest('photo', base64, mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleAnalyzeDrawing = async () => {
    if (!strokes.length || !canvasRef.current) {
      setErrorMsg('Draw a kanji in the box first before searching.');
      return;
    }
    const pngBase64 = canvasRef.current.toDataURL('image/png');
    await runFinderRequest('draw', pngBase64, 'image/png');
  };

  const isMastered = kanjiDetail ? masteredKanji.includes(kanjiDetail.kanji) : false;

  return (
    <div className="space-y-4">
      {/* Header & Mode Switch */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-amber-700 uppercase tracking-wide">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Travel & Quick Lookup</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 mt-0.5">
              Kanji Finder
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Snap a Japanese menu/sign photo or sketch strokes by hand to look up exact kanji, readings & Jukugo.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-100 rounded-2xl">
          <button
            type="button"
            onClick={() => setFinderMode('photo')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              finderMode === 'photo' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Photo Snapshot</span>
          </button>
          <button
            type="button"
            onClick={() => setFinderMode('draw')}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              finderMode === 'draw' ? 'bg-white text-zinc-950 shadow-xs' : 'text-zinc-600'
            }`}
          >
            <PenTool className="w-4 h-4" />
            <span>Draw to Search</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Photo Snapshot */}
      {finderMode === 'photo' && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-4">
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handlePhotoChosen(e)}
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handlePhotoChosen(e)}
          />

          <div className={`grid ${isMobile ? 'grid-cols-1' : 'grid-cols-2'} gap-2.5`}>
            <button
              type="button"
              disabled={searching}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              <Camera className="w-4 h-4" />
              <span>Take Snapshot</span>
            </button>
            <button
              type="button"
              disabled={searching}
              onClick={() => uploadInputRef.current?.click()}
              className="min-h-[48px] px-4 py-3 rounded-2xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 transition-colors"
            >
              <ImagePlus className="w-4 h-4" />
              <span>Upload Photo</span>
            </button>
          </div>

          {photoPreview ? (
            <div className="rounded-2xl border border-zinc-200 bg-[#FAF9F5] p-3 space-y-2.5">
              <img
                src={photoPreview}
                alt="Snapshot preview"
                className="w-full max-h-60 object-contain rounded-xl bg-white"
              />
              {photoPayload && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-zinc-500">
                    Tap a detected kanji below to inspect its dictionary entry.
                  </span>
                  <button
                    type="button"
                    disabled={searching}
                    onClick={() =>
                      void runFinderRequest('photo', photoPayload.base64, photoPayload.mimeType)
                    }
                    className="px-3 py-1.5 rounded-xl bg-white border border-zinc-200 text-xs font-bold text-zinc-800 hover:bg-zinc-100 shrink-0"
                  >
                    Re-scan
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-[#FAF9F5] py-8 px-4 text-center space-y-1">
              <div className="text-xs font-bold text-zinc-700">
                Snap a restaurant menu, station sign, or label
              </div>
              <div className="text-[11px] text-zinc-500">
                Works best when Japanese characters are in focus and well-lit.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Draw Kanji to Search */}
      {finderMode === 'draw' && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-4">
          <div className="flex flex-col items-center space-y-3">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 rounded-2xl border-2 border-zinc-900 bg-white overflow-hidden shadow-xs touch-none">
              {/* Subtle dashed grid guides */}
              <div className="pointer-events-none absolute inset-0">
                <div className="absolute left-1/2 top-0 bottom-0 border-l border-dashed border-zinc-200" />
                <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-zinc-200" />
              </div>
              <canvas
                ref={canvasRef}
                width={300}
                height={300}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onPointerCancel={handleCanvasPointerUp}
                className="relative z-10 w-full h-full cursor-crosshair touch-none bg-transparent"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <button
                type="button"
                disabled={!strokes.length || searching}
                onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                disabled={!strokes.length || searching}
                onClick={() => {
                  setStrokes([]);
                  setResult(null);
                  setSelectedCandidate(null);
                  setKanjiDetail(null);
                  setErrorMsg('');
                }}
                className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                disabled={!strokes.length || searching}
                onClick={() => void handleAnalyzeDrawing()}
                className="px-4 py-2 rounded-xl bg-[#FFD21E] hover:bg-amber-400 text-zinc-950 text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-50"
              >
                {searching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>{searching ? 'Finding...' : 'Find Kanji'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading / Error */}
      {searching && (
        <div className="bg-white rounded-3xl p-5 border border-zinc-200 flex items-center justify-center gap-2.5 text-xs font-bold text-zinc-700">
          <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
          <span>Recognizing Japanese characters...</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Results Strip */}
      {result && result.candidates.length > 0 && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-zinc-200 space-y-3">
          {result.detectedText && (
            <div className="rounded-2xl bg-[#FAF9F5] border border-zinc-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold text-zinc-400 uppercase">
                  Detected Text
                </div>
                <div className="jp-font text-sm font-bold text-zinc-950 truncate">
                  {result.detectedText}
                </div>
              </div>
              <button
                type="button"
                onClick={() => speakJapanese(result.detectedText)}
                className="w-9 h-9 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="text-xs font-extrabold text-zinc-900">
            Found Kanji Matches ({result.candidates.length})
          </div>

          <div className="flex flex-wrap gap-2">
            {result.candidates.map((c) => {
              const active = selectedCandidate?.kanji === c.kanji;
              return (
                <button
                  key={c.kanji}
                  type="button"
                  onClick={() => void loadCandidateDetail(c)}
                  className={`rounded-2xl px-3.5 py-2 border text-left transition-colors flex items-center gap-2.5 ${
                    active
                      ? 'bg-[#FFD21E] border-zinc-950 shadow-xs'
                      : 'bg-[#FAF9F5] border-zinc-200 hover:border-zinc-900'
                  }`}
                >
                  <span className="jp-font text-2xl font-extrabold text-zinc-950">{c.kanji}</span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-zinc-900 truncate max-w-[110px]">
                      {c.quickMeaning}
                    </div>
                    <div className="text-[10px] text-zinc-600">
                      {c.reading}
                      {c.jlptLevel ? ` · ${c.jlptLevel}` : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Kanji Live Detail Card */}
      {selectedCandidate && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border-2 border-[#FFD21E] space-y-4">
          {detailLoading ? (
            <div className="py-6 text-center text-xs font-semibold text-zinc-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading KanjiAPI.dev dictionary for 「{selectedCandidate.kanji}」...</span>
            </div>
          ) : kanjiDetail ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-16 h-16 rounded-2xl bg-[#FFF7D6] border border-amber-300 flex items-center justify-center jp-font text-4xl font-extrabold text-zinc-950 shrink-0">
                    {kanjiDetail.kanji}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-zinc-400">
                      JLPT {kanjiDetail.level} · {kanjiDetail.strokes} strokes
                    </div>
                    <div className="text-base font-extrabold text-zinc-950 leading-snug">
                      {kanjiDetail.meanings.slice(0, 4).join(', ')}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    speakJapanese(
                      kanjiDetail.kunReadings[0]?.kana.replace(/[.-]/g, '') ||
                        kanjiDetail.onReadings[0]?.kana ||
                        kanjiDetail.kanji
                    )
                  }
                  className="w-10 h-10 rounded-full bg-[#FFD21E] text-zinc-950 flex items-center justify-center shrink-0"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#FAF9F5] p-3 border border-zinc-200/80">
                  <div className="text-[10px] font-extrabold text-zinc-500 uppercase">Kun'yomi</div>
                  <div className="mt-1 space-y-0.5 text-xs">
                    {kanjiDetail.kunReadings.length ? (
                      kanjiDetail.kunReadings.slice(0, 4).map((r, idx) => (
                        <div key={idx} className="font-bold text-zinc-900">
                          <span className="jp-font">{r.kana}</span>{' '}
                          <span className="text-amber-700 font-semibold">({r.romaji})</span>
                        </div>
                      ))
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FAF9F5] p-3 border border-zinc-200/80">
                  <div className="text-[10px] font-extrabold text-zinc-500 uppercase">On'yomi</div>
                  <div className="mt-1 space-y-0.5 text-xs">
                    {kanjiDetail.onReadings.length ? (
                      kanjiDetail.onReadings.slice(0, 4).map((r, idx) => (
                        <div key={idx} className="font-bold text-zinc-900">
                          <span className="jp-font">{r.kana}</span>{' '}
                          <span className="text-amber-700 font-semibold">({r.romaji})</span>
                        </div>
                      ))
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </div>
                </div>
              </div>

              {kanjiDetail.jukugo && kanjiDetail.jukugo.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-zinc-500">Jukugo Compounds</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {kanjiDetail.jukugo.slice(0, 4).map((j, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => speakJapanese(j.reading || j.word)}
                        className="text-left rounded-xl bg-[#FAF9F5] hover:bg-amber-50 border border-zinc-200 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="jp-font text-xs font-bold text-zinc-950 truncate">
                            {j.word}{' '}
                            <span className="font-sans text-[11px] text-amber-700">
                              {j.reading} [{j.romaji}]
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate">{j.meaning}</div>
                        </div>
                        <Volume2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onPracticeStroke(kanjiDetail.kanji)}
                  className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Practice Stroke Order</span>
                </button>
                {onOpenInLibrary && (
                  <button
                    type="button"
                    onClick={() => onOpenInLibrary(kanjiDetail.kanji, kanjiDetail.level)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-900 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open in Library</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleMastered(kanjiDetail.kanji, kanjiDetail.level)}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                    isMastered ? 'bg-emerald-600 text-white' : 'bg-[#FFD21E] text-zinc-950'
                  }`}
                >
                  {isMastered && <Check className="w-3.5 h-3.5" />}
                  <span>{isMastered ? 'Learned' : 'Mark Learned'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="jp-font text-2xl font-extrabold text-zinc-950">
                  {selectedCandidate.kanji}
                </div>
                <div className="text-xs font-bold text-zinc-700">
                  {selectedCandidate.reading} · {selectedCandidate.quickMeaning}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPracticeStroke(selectedCandidate.kanji)}
                className="px-4 py-2 rounded-xl bg-zinc-950 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>Trace</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
