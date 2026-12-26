import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Heart,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { KanaCell } from '../data/kanaLibrary';
import { soundEffects, speakJapanese } from '../utils/japanese';
import { FlashBeeMascot } from './FlashBeeMascot';

interface KanaSnakeGameProps {
  chars: KanaCell[];
  distractors?: KanaCell[];
  goalCount?: number;
  onWin?: () => void;
  layoutMode?: 'mobile' | 'desktop';
}

interface Vec2 {
  x: number;
  y: number;
}

interface FoodOrb {
  cell: KanaCell;
  x: number;
  y: number;
  color: string;
  shade: string;
  pulse: number;
  isTarget: boolean;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  r: number;
}

type GamePhase = 'ready' | 'playing' | 'won' | 'lost';

const GRID_COLS = 9;
const GRID_ROWS = 7;
const LOGICAL_W = 450;
const LOGICAL_H = 350;
const CELL_W = LOGICAL_W / GRID_COLS;
const CELL_H = LOGICAL_H / GRID_ROWS;

const ORB_PALETTES = [
  { color: '#FF5A4E', shade: '#C92A2A' }, // coral apple
  { color: '#FF9F1C', shade: '#D97706' }, // tangerine
  { color: '#A855F7', shade: '#7E22CE' }, // plum berry
  { color: '#EC4899', shade: '#BE185D' }, // peach pink
];

function pickShuffled<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const KanaSnakeGame: React.FC<KanaSnakeGameProps> = ({
  chars,
  distractors = [],
  goalCount = 5,
  onWin,
  layoutMode = 'desktop',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const touchStartRef = useRef<Vec2 | null>(null);

  const [phase, setPhase] = useState<GamePhase>('ready');
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [targetCell, setTargetCell] = useState<KanaCell | null>(chars[0] || null);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'good' | 'bad' } | null>(null);

  // High-FPS mutable simulation state (kept out of React state for silky 60fps!)
  const simRef = useRef<{
    head: Vec2;
    dir: Vec2;
    nextDir: Vec2;
    speed: number;
    trail: (Vec2 | null)[];
    targetLength: number;
    foods: FoodOrb[];
    sparkles: Sparkle[];
    shakeTimer: number;
    time: number;
    lastFrame: number;
    score: number;
    hearts: number;
    targetCell: KanaCell | null;
    phase: GamePhase;
    queue: KanaCell[];
  }>({
    head: { x: LOGICAL_W * 0.25, y: LOGICAL_H * 0.5 },
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    speed: 108,
    trail: [],
    targetLength: 36,
    foods: [],
    sparkles: [],
    shakeTimer: 0,
    time: 0,
    lastFrame: 0,
    score: 0,
    hearts: 3,
    targetCell: chars[0] || null,
    phase: 'ready',
    queue: [],
  });

  const buildOrbWave = useCallback(
    (target: KanaCell, head: Vec2): FoodOrb[] => {
      const uniquePool = Array.from(
        new Map([...chars, ...distractors].map((c) => [c.kana, c])).values()
      ).filter((c) => c.kana !== target.kana);

      const wrongChoices = pickShuffled(uniquePool).slice(0, 3);
      const waveCells = pickShuffled([target, ...wrongChoices]);

      const placed: FoodOrb[] = [];
      const minGapFromHead = 95;
      const minGapBetweenOrbs = 76;

      waveCells.forEach((cell, idx) => {
        let chosen: Vec2 = {
          x: CELL_W * (1 + ((idx * 2 + 1) % (GRID_COLS - 2))),
          y: CELL_H * (1 + (idx % (GRID_ROWS - 2))),
        };
        for (let attempt = 0; attempt < 45; attempt++) {
          const cx = 36 + Math.random() * (LOGICAL_W - 72);
          const cy = 36 + Math.random() * (LOGICAL_H - 72);
          if (Math.hypot(cx - head.x, cy - head.y) < minGapFromHead) continue;
          if (placed.some((p) => Math.hypot(cx - p.x, cy - p.y) < minGapBetweenOrbs)) continue;
          chosen = { x: cx, y: cy };
          break;
        }
        const pal = ORB_PALETTES[idx % ORB_PALETTES.length];
        placed.push({
          cell,
          x: chosen.x,
          y: chosen.y,
          color: pal.color,
          shade: pal.shade,
          pulse: Math.random() * Math.PI * 2,
          isTarget: cell.kana === target.kana,
        });
      });

      return placed;
    },
    [chars, distractors]
  );

  const nextTargetFromQueue = useCallback((): KanaCell => {
    const sim = simRef.current;
    if (sim.queue.length === 0) {
      sim.queue = pickShuffled(chars);
    }
    return sim.queue.shift() || chars[0];
  }, [chars]);

  const setDirection = useCallback((dx: number, dy: number) => {
    const sim = simRef.current;
    // Prevent instant 180-degree self-reversal
    if (dx === -sim.dir.x && dy === -sim.dir.y) return;
    sim.nextDir = { x: dx, y: dy };
  }, []);

  const startGame = useCallback(() => {
    const sim = simRef.current;
    const startHead = { x: LOGICAL_W * 0.28, y: LOGICAL_H * 0.5 };
    sim.head = startHead;
    sim.dir = { x: 1, y: 0 };
    sim.nextDir = { x: 1, y: 0 };
    sim.speed = layoutMode === 'mobile' ? 96 : 112;
    sim.targetLength = 26;
    sim.trail = [];
    for (let i = 0; i < 24; i++) {
      sim.trail.push({ x: startHead.x - i * 3.5, y: startHead.y });
    }
    sim.sparkles = [];
    sim.shakeTimer = 0;
    sim.score = 0;
    sim.hearts = 3;
    sim.queue = pickShuffled(chars);
    const firstTarget = sim.queue.shift() || chars[0];
    sim.targetCell = firstTarget;
    sim.foods = buildOrbWave(firstTarget, startHead);
    sim.phase = 'playing';
    sim.lastFrame = performance.now();

    setScore(0);
    setHearts(3);
    setTargetCell(firstTarget);
    setFeedback(null);
    setPhase('playing');
    speakJapanese(firstTarget.kana);
  }, [chars, buildOrbWave, layoutMode]);

  // Spawn initial cute preview scene when ready
  useEffect(() => {
    const sim = simRef.current;
    sim.head = { x: LOGICAL_W * 0.34, y: LOGICAL_H * 0.54 };
    sim.dir = { x: 1, y: 0 };
    sim.nextDir = { x: 1, y: 0 };
    sim.trail = [];
    for (let i = 0; i < 28; i++) {
      sim.trail.push({
        x: sim.head.x - i * 3.4,
        y: sim.head.y + Math.sin(i * 0.28) * 14,
      });
    }
    const previewTarget = chars[0] || null;
    sim.targetCell = previewTarget;
    sim.foods = previewTarget ? buildOrbWave(previewTarget, sim.head) : [];
    sim.phase = 'ready';
    setPhase('ready');
    setTargetCell(previewTarget);
    setScore(0);
    setHearts(3);
    setFeedback(null);
  }, [chars, buildOrbWave]);

  // Keyboard controls (Arrow + WASD)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (simRef.current.phase !== 'playing') return;
      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        setDirection(0, -1);
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        setDirection(0, 1);
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        setDirection(-1, 0);
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        setDirection(1, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setDirection]);

  // Main silky 60fps canvas loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;

    const renderFrame = (now: number) => {
      const sim = simRef.current;
      const dt = Math.min(0.05, Math.max(0.001, (now - (sim.lastFrame || now)) / 1000));
      sim.lastFrame = now;
      sim.time += dt;

      if (sim.shakeTimer > 0) sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);

      // Step simulation when playing
      if (sim.phase === 'playing') {
        // Gentle turn steering lerp for soft plush turns
        sim.dir.x += (sim.nextDir.x - sim.dir.x) * Math.min(1, dt * 16);
        sim.dir.y += (sim.nextDir.y - sim.dir.y) * Math.min(1, dt * 16);
        const mag = Math.hypot(sim.dir.x, sim.dir.y) || 1;
        sim.dir.x /= mag;
        sim.dir.y /= mag;

        const prevX = sim.head.x;
        const prevY = sim.head.y;
        sim.head.x += sim.dir.x * sim.speed * dt;
        sim.head.y += sim.dir.y * sim.speed * dt;

        // Soft wrap-around edges (no frustrating instant wall deaths!)
        let wrapped = false;
        if (sim.head.x < 10) {
          sim.head.x = LOGICAL_W - 10;
          wrapped = true;
        } else if (sim.head.x > LOGICAL_W - 10) {
          sim.head.x = 10;
          wrapped = true;
        }
        if (sim.head.y < 10) {
          sim.head.y = LOGICAL_H - 10;
          wrapped = true;
        } else if (sim.head.y > LOGICAL_H - 10) {
          sim.head.y = 10;
          wrapped = true;
        }

        if (wrapped) {
          sim.trail.unshift(null); // Break stroke cleanly across screen wrap!
        } else if (Math.hypot(sim.head.x - prevX, sim.head.y - prevY) > 0.4) {
          sim.trail.unshift({ x: sim.head.x, y: sim.head.y });
        }

        // Trim trail to desired plump body length
        const maxPoints = Math.floor(sim.targetLength);
        if (sim.trail.length > maxPoints) {
          sim.trail.length = maxPoints;
        }

        // Check orb collisions
        for (let i = 0; i < sim.foods.length; i++) {
          const orb = sim.foods[i];
          const d = Math.hypot(sim.head.x - orb.x, sim.head.y - orb.y);
          if (d < 30) {
            if (orb.isTarget) {
              // Yum! Correct kana!
              soundEffects.play('hit');
              speakJapanese(orb.cell.kana);
              sim.score += 1;
              sim.targetLength += 10;
              sim.speed = Math.min(155, sim.speed + 5);
              setScore(sim.score);
              setFeedback({ text: `Yum! ${orb.cell.kana} = "${orb.cell.romaji}"`, tone: 'good' });

              // Burst happy sparkles
              for (let s = 0; s < 14; s++) {
                const ang = (Math.PI * 2 * s) / 14 + Math.random() * 0.3;
                const spd = 60 + Math.random() * 90;
                sim.sparkles.push({
                  x: orb.x,
                  y: orb.y,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  life: 0.55,
                  maxLife: 0.55,
                  color: s % 2 === 0 ? '#FFD21E' : '#FFFFFF',
                  r: 3 + Math.random() * 3,
                });
              }

              if (sim.score >= goalCount) {
                sim.phase = 'won';
                setPhase('won');
                onWin?.();
              } else {
                const nextT = nextTargetFromQueue();
                sim.targetCell = nextT;
                sim.foods = buildOrbWave(nextT, sim.head);
                setTargetCell(nextT);
              }
            } else {
              // Oops! Wrong kana!
              soundEffects.play('miss');
              sim.hearts = Math.max(0, sim.hearts - 1);
              sim.shakeTimer = 0.28;
              setHearts(sim.hearts);
              setFeedback({
                text: `Oops! That was ${orb.cell.kana} (${orb.cell.romaji})`,
                tone: 'bad',
              });
              // Remove eaten wrong orb gently
              sim.foods.splice(i, 1);

              if (sim.hearts <= 0) {
                sim.phase = 'lost';
                setPhase('lost');
              }
            }
            break;
          }
        }
      }

      // Update sparkles
      for (let i = sim.sparkles.length - 1; i >= 0; i--) {
        const sp = sim.sparkles[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.94;
        sp.vy *= 0.94;
        sp.life -= dt;
        if (sp.life <= 0) sim.sparkles.splice(i, 1);
      }

      // --- DRAW ---
      ctx.save();
      ctx.scale(dpr, dpr);

      if (sim.shakeTimer > 0) {
        const mag = sim.shakeTimer * 18;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // 1) Bright soft lime checkerboard meadow (Google Snake inspired!)
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#A9DB4A' : '#9FD142';
          ctx.fillRect(c * CELL_W, r * CELL_H, CELL_W + 0.5, CELL_H + 0.5);
        }
      }

      // 2) Draw cute plump glossy Kana orbs
      for (const orb of sim.foods) {
        const bob = Math.sin(sim.time * 4 + orb.pulse) * 2.2;
        const ox = orb.x;
        const oy = orb.y + bob;
        const radius = 21;

        // Soft ground shadow
        ctx.fillStyle = 'rgba(45, 76, 20, 0.22)';
        ctx.beginPath();
        ctx.ellipse(ox, orb.y + 18, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Outer orb body
        ctx.fillStyle = orb.color;
        ctx.beginPath();
        ctx.arc(ox, oy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = orb.shade;
        ctx.stroke();

        // Tiny cute leaf on top (apple/berry charm!)
        ctx.fillStyle = '#3B9E2E';
        ctx.beginPath();
        ctx.ellipse(ox + 5, oy - radius + 1, 6, 3.2, -0.45, 0, Math.PI * 2);
        ctx.fill();

        // Soft top-left glossy highlight
        ctx.fillStyle = 'rgba(255,255,255,0.38)';
        ctx.beginPath();
        ctx.ellipse(ox - 7, oy - 9, 6, 3.5, -0.5, 0, Math.PI * 2);
        ctx.fill();

        // Crisp big white Japanese kana
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 22px "Noto Sans JP", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 3;
        ctx.fillText(orb.cell.kana, ox, oy + 1.5);
        ctx.shadowBlur = 0;
      }

      // 3) Draw soft rounded continuous snake body (zero clunky squares!)
      const drawTrailPath = () => {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < sim.trail.length; i++) {
          const p = sim.trail[i];
          if (!p) {
            started = false;
            continue;
          }
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
      };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft ground shadow beneath snake
      ctx.save();
      ctx.translate(0, 5);
      drawTrailPath();
      ctx.strokeStyle = 'rgba(35, 62, 16, 0.24)';
      ctx.lineWidth = 28;
      ctx.stroke();
      ctx.restore();

      // Deep outline body
      drawTrailPath();
      ctx.strokeStyle = '#2653C7';
      ctx.lineWidth = 29;
      ctx.stroke();

      // Main bright glossy blue snake body
      drawTrailPath();
      ctx.strokeStyle = '#4B7DF7';
      ctx.lineWidth = 23;
      ctx.stroke();

      // Cute top glossy stripe
      ctx.save();
      ctx.translate(0, -3);
      drawTrailPath();
      ctx.strokeStyle = 'rgba(165, 200, 255, 0.55)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();

      // 4) Cute round head with tracking googly eyes & flicking tongue!
      const hx = sim.head.x;
      const hy = sim.head.y;
      const angle = Math.atan2(sim.dir.y, sim.dir.x);

      // Flicking red tongue when close to any orb (or periodically!)
      const nearestOrbDist = sim.foods.reduce(
        (min, f) => Math.min(min, Math.hypot(hx - f.x, hy - f.y)),
        999
      );
      const flick =
        sim.phase === 'playing' && (nearestOrbDist < 95 || Math.sin(sim.time * 5.2) > 0.85);
      if (flick) {
        const tx = hx + Math.cos(angle) * 24;
        const ty = hy + Math.sin(angle) * 24;
        const perpX = -Math.sin(angle) * 3.5;
        const perpY = Math.cos(angle) * 3.5;
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hx + Math.cos(angle) * 14, hy + Math.sin(angle) * 14);
        ctx.lineTo(tx, ty);
        ctx.lineTo(tx + Math.cos(angle) * 5 + perpX, ty + Math.sin(angle) * 5 + perpY);
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + Math.cos(angle) * 5 - perpX, ty + Math.sin(angle) * 5 - perpY);
        ctx.stroke();
      }

      // Head base
      ctx.fillStyle = '#4B7DF7';
      ctx.strokeStyle = '#2653C7';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hx, hy, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Track target orb with adorable big white eyes!
      const targetOrb = sim.foods.find((f) => f.isTarget) || sim.foods[0];
      const lookAngle = targetOrb
        ? Math.atan2(targetOrb.y - hy, targetOrb.x - hx)
        : angle;

      const sideX = -Math.sin(angle) * 7.2;
      const sideY = Math.cos(angle) * 7.2;
      const fwdX = Math.cos(angle) * 4.5;
      const fwdY = Math.sin(angle) * 4.5;

      for (const s of [-1, 1]) {
        const ex = hx + fwdX + sideX * s;
        const ey = hy + fwdY + sideY * s;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex, ey, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#1E3A8A';
        ctx.stroke();

        // Pupil follows the target kana!
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(
          ex + Math.cos(lookAngle) * 2.2,
          ey + Math.sin(lookAngle) * 2.2,
          3.1,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Tiny eye shine
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(
          ex + Math.cos(lookAngle) * 1.4 - 1,
          ey + Math.sin(lookAngle) * 1.4 - 1,
          1.1,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // 5) Draw sparkle particles
      for (const sp of sim.sparkles) {
        ctx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [buildOrbWave, goalCount, nextTargetFromQueue, onWin]);

  // Smooth touch swipe steering right on the meadow!
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const start = touchStartRef.current;
    const t = e.touches[0];
    if (!start || !t || simRef.current.phase !== 'playing') return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.hypot(dx, dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else {
      setDirection(0, dy > 0 ? 1 : -1);
    }
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const isMobile = layoutMode === 'mobile';

  return (
    <div className="space-y-3">
      {/* Tactile Target Banner */}
      <div className="rounded-2xl bg-[#FFFDF2] border-2 border-zinc-950 p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {targetCell && (
            <button
              type="button"
              onClick={() => speakJapanese(targetCell.kana)}
              className="px-3 py-1.5 rounded-xl bg-[#FFD21E] border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm inline-flex items-center gap-1.5 shrink-0 active:translate-y-[1px]"
              title="Hear target sound"
            >
              <Volume2 className="w-4 h-4" />
              <span>Eat: &ldquo;{targetCell.romaji}&rdquo;</span>
            </button>
          )}
          <span className="text-xs font-extrabold text-zinc-700 tabular-nums truncate">
            {score} / {goalCount}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0" aria-label={`Hearts: ${hearts}`}>
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`w-4 h-4 ${
                i < hearts ? 'fill-rose-500 text-rose-600' : 'text-zinc-300'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Grass Meadow Canvas */}
      <div className="relative rounded-3xl overflow-hidden border-4 border-[#578A34] bg-[#9FD142] shadow-[0_6px_0_#3F6923]">
        <canvas
          ref={canvasRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          className="w-full h-auto block touch-none select-none"
        />

        {/* Ready Overlay */}
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-[#2C4A18]/50 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-2.5">
            <FlashBeeMascot mood="cheer" size="sm" />
            <div className="text-white font-extrabold text-lg leading-tight drop-shadow-sm">
              Cute Kana Snake!
            </div>
            <p className="text-white/95 text-xs font-semibold max-w-[260px] leading-snug">
              Steer the snake to eat the matching Kana for the romaji shown above. Hit {goalCount} in a row to pass!
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-1 min-h-[44px] px-6 rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-sm inline-flex items-center gap-2 active:translate-y-[1px]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Snake Test!</span>
            </button>
          </div>
        )}

        {/* Win Overlay */}
        {phase === 'won' && (
          <div className="absolute inset-0 bg-emerald-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-2.5">
            <FlashBeeMascot mood="cheer" size="md" />
            <div className="inline-flex items-center gap-1.5 text-[#FFD21E] font-extrabold text-lg">
              <CheckCircle2 className="w-5 h-5" />
              <span>Snake Test Cleared!</span>
            </div>
            <p className="text-white/95 text-xs font-semibold max-w-[240px]">
              You chomped all {goalCount} characters like a pro. You&apos;ve officially mastered this row!
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-1 min-h-[40px] px-5 rounded-2xl bg-white hover:bg-zinc-100 border-2 border-zinc-950 text-zinc-950 font-extrabold text-xs inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Play Again</span>
            </button>
          </div>
        )}

        {/* Lost Overlay */}
        {phase === 'lost' && (
          <div className="absolute inset-0 bg-rose-950/65 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center gap-2.5">
            <FlashBeeMascot mood="think" size="sm" />
            <div className="text-white font-extrabold text-base">
              So close! ({score}/{goalCount})
            </div>
            <p className="text-white/90 text-xs max-w-[230px]">
              Peek back at Learn if any character tricked you, or hop straight back in!
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-1 min-h-[42px] px-5 rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-xs inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
          </div>
        )}
      </div>

      {/* Quick Pop Feedback Toast */}
      {feedback && phase === 'playing' && (
        <div
          className={`rounded-xl px-3 py-1.5 text-center text-xs font-extrabold border ${
            feedback.tone === 'good'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tactile D-Pad (especially handy on mobile / mouse) */}
      <div className="flex flex-col items-center gap-1.5 pt-0.5">
        <span className="text-[10px] font-bold text-zinc-400">
          {isMobile ? 'Swipe on grass or tap arrows' : 'Arrow Keys / WASD or tap arrows'}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          <div />
          <button
            type="button"
            onClick={() => setDirection(0, -1)}
            aria-label="Up"
            className="w-11 h-10 rounded-xl bg-white border-2 border-zinc-300 border-b-4 active:translate-y-[1px] hover:border-zinc-950 flex items-center justify-center text-zinc-800"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            onClick={() => setDirection(-1, 0)}
            aria-label="Left"
            className="w-11 h-10 rounded-xl bg-white border-2 border-zinc-300 border-b-4 active:translate-y-[1px] hover:border-zinc-950 flex items-center justify-center text-zinc-800"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDirection(0, 1)}
            aria-label="Down"
            className="w-11 h-10 rounded-xl bg-white border-2 border-zinc-300 border-b-4 active:translate-y-[1px] hover:border-zinc-950 flex items-center justify-center text-zinc-800"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setDirection(1, 0)}
            aria-label="Right"
            className="w-11 h-10 rounded-xl bg-white border-2 border-zinc-300 border-b-4 active:translate-y-[1px] hover:border-zinc-950 flex items-center justify-center text-zinc-800"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
