import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Loader2, Send, Trash2, Volume2, X } from 'lucide-react';
import { speakJapanese } from '../utils/japanese';

const BUBBLE_SIZE = 44;
const EDGE_MARGIN = 12;
const TOP_SAFE = 14;
const BOTTOM_SAFE_GLOBAL = 128;
const BOTTOM_SAFE_CONTAINED = 128;
const POS_STORAGE_KEY = 'nihongoflash_flash_bubble_pos_v2';

interface BubblePos {
  side: 'left' | 'right';
  top: number;
}

interface QuickMessage {
  id: string;
  query: string;
  answer: string;
  isError?: boolean;
}

function containsJapanese(text: string): boolean {
  return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9faf]/.test(text);
}

function extractJapaneseLine(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const jaLines = lines.filter((l) => containsJapanese(l));
  return jaLines[0] || text;
}

function clampTop(top: number, containerH: number, bottomSafe: number): number {
  const maxTop = Math.max(TOP_SAFE, containerH - BUBBLE_SIZE - bottomSafe);
  return Math.min(Math.max(TOP_SAFE, top), maxTop);
}

interface FloatingTranslateBubbleProps {
  contained?: boolean;
}

export const FloatingTranslateBubble: React.FC<FloatingTranslateBubbleProps> = ({
  contained = false,
}) => {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const bottomSafe = contained ? BOTTOM_SAFE_CONTAINED : BOTTOM_SAFE_GLOBAL;

  const [open, setOpen] = useState(false);
  const [bounds, setBounds] = useState(() => ({
    w: contained ? 390 : typeof window !== 'undefined' ? window.innerWidth : 1200,
    h: contained ? 780 : typeof window !== 'undefined' ? window.innerHeight : 760,
  }));

  const [pos, setPos] = useState<BubblePos>(() => {
    const h = contained ? 780 : typeof window !== 'undefined' ? window.innerHeight : 760;
    const fallback: BubblePos = {
      side: 'right',
      top: clampTop(h - BUBBLE_SIZE - bottomSafe, h, bottomSafe),
    };
    if (contained || typeof window === 'undefined') return fallback;
    try {
      const raw = window.localStorage.getItem(POS_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<BubblePos>;
      return {
        side: parsed?.side === 'left' ? 'left' : 'right',
        top:
          typeof parsed?.top === 'number' && Number.isFinite(parsed.top)
            ? clampTop(parsed.top, h, bottomSafe)
            : fallback.top,
      };
    } catch {
      return fallback;
    }
  });

  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState<QuickMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    const measure = () => {
      if (contained) {
        const parent = anchorRef.current?.parentElement;
        if (parent) {
          const rect = parent.getBoundingClientRect();
          const w = Math.max(240, rect.width);
          const h = Math.max(320, rect.height);
          setBounds({ w, h });
          setPos((prev) => ({ side: prev.side, top: clampTop(prev.top, h, bottomSafe) }));
        }
        return;
      }
      const w = window.innerWidth;
      const h = window.innerHeight;
      setBounds({ w, h });
      setPos((prev) => ({ side: prev.side, top: clampTop(prev.top, h, bottomSafe) }));
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [contained, bottomSafe]);

  useEffect(() => {
    if (contained) return;
    try {
      window.localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(pos));
    } catch {
      // ignore
    }
  }, [pos, contained]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 80);
    }
  }, [open]);

  useEffect(() => {
    if (open && listEndRef.current) {
      listEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, open]);

  const restingX =
    pos.side === 'left' ? EDGE_MARGIN : Math.max(EDGE_MARGIN, bounds.w - BUBBLE_SIZE - EDGE_MARGIN);
  const currentX = dragCoords ? dragCoords.x : restingX;
  const currentY = dragCoords ? dragCoords.y : pos.top;

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: restingX,
      originY: pos.top,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) < 6) return;

    state.moved = true;
    if (!isDragging) setIsDragging(true);

    const nextX = Math.min(Math.max(8, state.originX + dx), Math.max(8, bounds.w - BUBBLE_SIZE - 8));
    const nextY = Math.min(
      Math.max(8, state.originY + dy),
      Math.max(8, bounds.h - BUBBLE_SIZE - 8)
    );
    setDragCoords({ x: nextX, y: nextY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (!state.moved) {
      setDragCoords(null);
      setIsDragging(false);
      setOpen((prev) => !prev);
      return;
    }

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    const dropCenterX = state.originX + dx + BUBBLE_SIZE / 2;
    const dropY = state.originY + dy;

    const snappedSide: 'left' | 'right' = dropCenterX < bounds.w / 2 ? 'left' : 'right';
    const snappedTop = clampTop(dropY, bounds.h, bottomSafe);

    setDragCoords(null);
    setIsDragging(false);
    setPos({ side: snappedSide, top: snappedTop });
  };

  const handlePointerCancel = () => {
    dragRef.current = null;
    setDragCoords(null);
    setIsDragging(false);
  };

  const handleSend = async () => {
    const q = inputText.trim();
    if (!q || loading) return;

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setInputText('');
    setLoading(true);

    try {
      const resp = await fetch('/api/openrouter/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = (await resp.json()) as { ok?: boolean; answer?: string; error?: string };
      if (!resp.ok || !data?.ok || !data?.answer) {
        setMessages((prev) => [
          ...prev.slice(-11),
          {
            id,
            query: q,
            answer: data?.error || 'Belum bisa memproses sekarang. Coba lagi sebentar ya.',
            isError: true,
          },
        ]);
        return;
      }
      setMessages((prev) => [...prev.slice(-11), { id, query: q, answer: data.answer! }]);
    } catch {
      setMessages((prev) => [
        ...prev.slice(-11),
        {
          id,
          query: q,
          answer: 'Koneksi sedang terganggu. Coba kirim ulang ya.',
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1400);
    } catch {
      // ignore
    }
  };

  const posMode = contained ? 'absolute' : 'fixed';
  const compactPanel = contained || bounds.w < 640;

  const panelStyle: React.CSSProperties = compactPanel
    ? {
        left: 10,
        right: 10,
        bottom: bottomSafe + BUBBLE_SIZE + 10,
        maxHeight: contained ? Math.min(460, bounds.h - bottomSafe - BUBBLE_SIZE - 28) : '62vh',
      }
    : {
        width: 340,
        maxHeight: Math.min(470, bounds.h - 48),
        ...(pos.side === 'right'
          ? { right: EDGE_MARGIN + BUBBLE_SIZE + 10 }
          : { left: EDGE_MARGIN + BUBBLE_SIZE + 10 }),
        top: Math.min(
          Math.max(14, pos.top - 180),
          Math.max(14, bounds.h - Math.min(470, bounds.h - 48) - 20)
        ),
      };

  return (
    <div ref={anchorRef} className={contained ? 'pointer-events-none absolute inset-0 z-[90]' : ''}>
      {open && (
        <div
          style={panelStyle}
          className={`${posMode} pointer-events-auto z-[90] flex flex-col rounded-2xl bg-white border-2 border-zinc-950 shadow-xl overflow-hidden`}
          role="dialog"
          aria-label="Flash Translate"
        >
          {/* Header */}
          <div className="px-3.5 py-2.5 bg-[#FFD21E] border-b-2 border-zinc-950 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-full bg-white border border-zinc-950 flex items-center justify-center text-xs leading-none shrink-0">
                ⚡
              </span>
              <div className="min-w-0">
                <div className="font-extrabold text-xs text-zinc-950 leading-tight truncate">
                  Flash Translate
                </div>
                <div className="text-[10px] font-semibold text-zinc-800 truncate">
                  Terjemahan · Keigo · Sonkeigo · Kasual
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMessages([])}
                  className="w-7 h-7 rounded-lg bg-white/80 hover:bg-white border border-zinc-950/20 text-zinc-800 flex items-center justify-center"
                  title="Bersihkan"
                  aria-label="Clear history"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-lg bg-white/90 hover:bg-white border border-zinc-950/20 text-zinc-950 flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Simple results feed */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#FAF9F5] min-h-[120px]">
            {messages.length === 0 && !loading && (
              <div className="text-center py-6 px-2 space-y-1.5">
                <div className="text-2xl leading-none">⚡</div>
                <div className="text-xs font-extrabold text-zinc-900">
                  Ketik apa saja, langsung dijawab
                </div>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Contoh: &ldquo;食べる keigo&rdquo;, &ldquo;sonkeigo pergi&rdquo;, atau tempel kalimat Jepang / Indonesia untuk langsung diterjemahkan.
                </p>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className="space-y-1.5">
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-zinc-950 text-white px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words">
                    {m.query}
                  </div>
                </div>

                <div className="flex justify-start">
                  <div
                    className={`max-w-[92%] rounded-2xl rounded-tl-sm px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words border ${
                      m.isError
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-white border-zinc-200 text-zinc-950 font-medium'
                    }`}
                  >
                    <div>{m.answer}</div>
                    {!m.isError && (
                      <div className="flex items-center justify-end gap-1 mt-1.5 pt-1 border-t border-zinc-100">
                        {containsJapanese(m.answer) && (
                          <button
                            type="button"
                            onClick={() => speakJapanese(extractJapaneseLine(m.answer))}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-zinc-100 text-[10px] font-bold text-zinc-600"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>Audio</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopy(m.id, m.answer)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md hover:bg-zinc-100 text-[10px] font-bold text-zinc-600"
                        >
                          {copiedId === m.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Disalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Salin</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-tl-sm bg-white border border-zinc-200 px-3 py-2 text-xs text-zinc-500 inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500" />
                  <span>Menerjemahkan...</span>
                </div>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Simple Google-Translate-like input bar */}
          <div className="p-2.5 bg-white border-t border-zinc-200 flex items-end gap-2 shrink-0">
            <textarea
              ref={inputRef}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              maxLength={1000}
              placeholder="Ketik teks atau tanya keigo..."
              className="flex-1 min-h-[38px] max-h-24 rounded-xl bg-zinc-100 border border-transparent focus:border-zinc-950 focus:bg-white focus:outline-none px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 resize-none leading-snug"
            />
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={loading || !inputText.trim()}
              aria-label="Send"
              className="w-9 h-9 rounded-xl bg-[#FFD21E] hover:bg-amber-400 disabled:bg-zinc-200 disabled:text-zinc-400 border border-zinc-950 disabled:border-transparent text-zinc-950 flex items-center justify-center shrink-0 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {/* Sleek flat 2D yellow flash badge */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        aria-label={open ? 'Close Flash Translate' : 'Open Flash Translate'}
        title="Geser · Ketuk untuk translate"
        style={{
          left: currentX,
          top: currentY,
          width: BUBBLE_SIZE,
          height: BUBBLE_SIZE,
          transition: isDragging
            ? 'none'
            : 'left 0.22s cubic-bezier(0.22, 1, 0.36, 1), top 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className={`${posMode} pointer-events-auto z-[95] rounded-full bg-[#FFD21E] border-2 border-zinc-950 shadow-md hover:bg-[#FFDC4A] flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing active:scale-95 focus:outline-none focus:ring-2 focus:ring-amber-300`}
      >
        <span aria-hidden="true" className="text-[20px] leading-none select-none">
          ⚡
        </span>
      </button>
    </div>
  );
};
