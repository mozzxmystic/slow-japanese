import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Play, RotateCcw, Trophy } from 'lucide-react';
import {
  BOSS_STAGES,
  ISLANDS,
  MONSTER_ROSTER,
  TIER_ORDER,
  getWaveForArea,
  type BossStage,
  type RpgSaveData,
  type RpgTier,
} from '../data/riderRpgData';

interface RpgWorldMapProps {
  save: RpgSaveData;
  onStartStage: (stage: BossStage, waveNumber: number) => void;
}

const ELEMENT_TAG: Record<string, string> = {
  fire: '火 Fire',
  water: '水 Water',
  river: '川 River',
  wood: '木 Wood',
  wind: '風 Wind',
  lightning: '電 Lightning',
};

const TIER_LABEL: Record<RpgTier, string> = {
  KANA: 'Kana (2)',
  N5: 'N5 (5)',
  N4: 'N4 (5)',
  N3: 'N3 (5)',
  N2: 'N2 (5)',
  N1: 'N1 (5)',
};

export const RpgWorldMap: React.FC<RpgWorldMapProps> = ({ save, onStartStage }) => {
  const [selectedTier, setSelectedTier] = useState<RpgTier>('KANA');
  const tierStages = useMemo(
    () => BOSS_STAGES.filter((s) => s.tier === selectedTier),
    [selectedTier]
  );
  const tierIslands = useMemo(
    () => ISLANDS.filter((i) => i.tier === selectedTier),
    [selectedTier]
  );

  const [selectedId, setSelectedId] = useState<number>(() => {
    const firstUncleared = BOSS_STAGES.find((s) => !save.clearedStages.includes(s.id));
    return firstUncleared ? firstUncleared.id : 1;
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const selected = useMemo(
    () => tierStages.find((s) => s.id === selectedId) || tierStages[0] || BOSS_STAGES[0],
    [tierStages, selectedId]
  );

  const islandMonsters = useMemo(
    () => MONSTER_ROSTER.filter((m) => !m.isBoss && m.islandId === selected.islandId),
    [selected.islandId]
  );

  const isCleared = save.clearedStages.includes(selected.id);
  const nextWave = getWaveForArea(save, selected);
  const isBossWave = nextWave >= selected.totalWaves;
  const mapViewWidth = tierIslands.length * 48 + 10;
  const mapPxWidth = tierIslands.length === 2 ? 420 : 980;
  const tierClearedCount = tierStages.filter((s) => save.clearedStages.includes(s.id)).length;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const pct = selected.mapPos.x / mapViewWidth;
    el.scrollTo({
      left: Math.max(0, pct * el.scrollWidth - el.clientWidth / 2),
      behavior: 'smooth',
    });
  }, [selected.id, selected.mapPos.x, mapViewWidth]);

  const handleSelectTier = (tier: RpgTier) => {
    setSelectedTier(tier);
    const firstInTier = BOSS_STAGES.filter((s) => s.tier === tier);
    const nextUncleared = firstInTier.find((s) => !save.clearedStages.includes(s.id));
    setSelectedId(nextUncleared ? nextUncleared.id : firstInTier[0].id);
  };

  return (
    <div className="space-y-3">
      {/* 0 → N1 Proficiency Tier Selector */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {TIER_ORDER.map((tier) => {
          const active = selectedTier === tier;
          return (
            <button
              key={tier}
              type="button"
              onClick={() => handleSelectTier(tier)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold border whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-zinc-950 border-zinc-950 text-[#FFD21E]'
                  : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-950'
              }`}
            >
              {TIER_LABEL[tier]}
            </button>
          );
        })}
      </div>

      {/* Wide Scrollable Tier Archipelago */}
      <div className="rounded-3xl overflow-hidden border-2 border-zinc-950 bg-[#0B3B66] shadow-[0_5px_0_#18181B]">
        <div
          ref={scrollRef}
          className="overflow-x-auto no-scrollbar relative"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <div className="relative h-[220px]" style={{ width: `${mapPxWidth}px`, minWidth: '100%' }}>
            <svg
              viewBox={`0 0 ${mapViewWidth} 68`}
              className="w-full h-full block"
              preserveAspectRatio="none"
            >
              <rect x="0" y="0" width={mapViewWidth} height="68" fill="#165B8D" />
              <rect x="0" y="14" width={mapViewWidth} height="2" fill="#2980B9" opacity="0.45" />
              <rect x="0" y="34" width={mapViewWidth} height="2" fill="#2980B9" opacity="0.4" />
              <rect x="0" y="54" width={mapViewWidth} height="2" fill="#2980B9" opacity="0.45" />

              {/* Isolated Islands */}
              {tierIslands.map((isl, idx) => {
                const startX = idx * 48 + 4;
                const d = `M${startX},44 L${startX + 8},16 L${startX + 34},14 L${startX + 43},34 L${startX + 38},54 L${startX + 10},56 Z`;
                return (
                  <path
                    key={isl.id}
                    d={d}
                    fill={isl.islandColor}
                    stroke={isl.islandStroke}
                    strokeWidth="1.3"
                  />
                );
              })}

              {/* Golden Dashed Path Connecting Every Level */}
              <polyline
                points={tierStages.map((s) => `${s.mapPos.x},${s.mapPos.y * 0.68}`).join(' ')}
                fill="none"
                stroke="#FEF08A"
                strokeWidth="0.9"
                strokeDasharray="2 1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Island Banner Labels */}
            {tierIslands.map((isl, idx) => {
              const cx = idx * 48 + 26;
              return (
                <div
                  key={isl.id}
                  style={{
                    left: `${(cx / mapViewWidth) * 100}%`,
                    top: '87%',
                    fontFamily: '"Silkscreen", monospace',
                  }}
                  className="-translate-x-1/2 -translate-y-1/2 absolute px-2 py-0.5 rounded bg-black/65 text-[#FFD21E] text-[9px] font-bold pointer-events-none whitespace-nowrap"
                >
                  {isl.name}
                  {isl.promptMode === 'jukugo' ? ' · JUKUGO' : ''}
                </div>
              );
            })}

            {/* Level Pins */}
            {tierStages.map((st) => {
              const active = st.id === selected.id;
              const cleared = save.clearedStages.includes(st.id);
              const isIslandBoss = st.levelInTier % 5 === 0;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedId(st.id)}
                  style={{
                    left: `${(st.mapPos.x / mapViewWidth) * 100}%`,
                    top: `${st.mapPos.y}%`,
                  }}
                  aria-label={`Select Level ${st.id}: ${st.name}`}
                  className={`-translate-x-1/2 -translate-y-1/2 absolute rounded-xl border-2 flex items-center justify-center font-extrabold text-[10px] transition-transform ${
                    isIslandBoss ? 'w-9 h-9' : 'w-8 h-8'
                  } ${
                    active
                      ? 'scale-125 bg-[#FFD21E] border-zinc-950 text-zinc-950 shadow-lg z-20'
                      : cleared
                      ? 'bg-emerald-500 border-white text-white shadow z-10'
                      : isIslandBoss
                      ? 'bg-rose-700 border-[#FFD21E] text-[#FFD21E] shadow z-10 hover:scale-110'
                      : 'bg-zinc-950/90 border-[#FFD21E] text-[#FFD21E] shadow z-10 hover:scale-110'
                  }`}
                >
                  {cleared ? (
                    <Trophy className="w-3.5 h-3.5" />
                  ) : isIslandBoss ? (
                    <Crown className="w-3.5 h-3.5" />
                  ) : (
                    st.levelInTier
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-3 py-1.5 bg-black/65 flex items-center justify-between text-[10px] font-bold text-[#FFD21E]">
          <span style={{ fontFamily: '"Silkscreen", monospace' }}>
            {selectedTier} · {tierClearedCount}/{tierStages.length} CLEARED (TOTAL {save.clearedStages.length}/{BOSS_STAGES.length})
          </span>
          {tierIslands.length > 2 && <span className="text-zinc-300">Swipe ↔</span>}
        </div>
      </div>

      {/* Selected Level Launch & Grind Card */}
      <div className="rounded-3xl bg-white border-2 border-zinc-950 p-4 space-y-3 shadow-[0_4px_0_#18181B]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-amber-700">
              {selected.tier} Lv.{selected.levelInTier} ·{' '}
              {selected.promptMode === 'jukugo' ? 'Jukugo Compounds' : selected.promptMode.toUpperCase()} · Weak:{' '}
              {ELEMENT_TAG[selected.weakness]}
            </div>
            <h3 className="text-base font-extrabold text-zinc-950 mt-0.5">
              {selected.name}{' '}
              <span className="jp-font text-xs font-bold text-zinc-500">({selected.jpName})</span>
            </h3>
            <p className="text-xs text-zinc-600 mt-0.5">
              {selected.totalWaves} waves (W1: 1 foe · W2: 2 foes · W3+: 3 foes · always replayable!)
            </p>
          </div>
          <span className="text-[11px] font-extrabold text-emerald-700 tabular-nums shrink-0">
            {isCleared ? 'Cleared ✓' : `W${nextWave}/${selected.totalWaves}`}
          </span>
        </div>

        {/* Always-Clickable Replayable Wave Buttons */}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: selected.totalWaves }, (_, i) => i + 1).map((wn) => {
            const done = isCleared || wn < nextWave;
            const current = !isCleared && wn === nextWave;
            const boss = wn === selected.totalWaves;
            return (
              <button
                key={wn}
                type="button"
                onClick={() => onStartStage(selected, wn)}
                className={`flex-1 py-1.5 rounded-xl text-[10px] font-extrabold border transition-colors ${
                  current
                    ? boss
                      ? 'bg-rose-600 border-zinc-950 text-white'
                      : 'bg-[#FFD21E] border-zinc-950 text-zinc-950'
                    : done
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:border-zinc-950'
                }`}
              >
                {boss ? 'BOSS' : `W${wn}`}
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-zinc-600 leading-relaxed">
          <span className="font-bold text-zinc-900">Enemies here: </span>
          {islandMonsters.map((m) => m.name).join(' · ')}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-100">
          <span className="text-[11px] font-bold text-amber-800 truncate">
            Reward: +{selected.xpReward} XP · {selected.promptMode.toUpperCase()}
          </span>
          <button
            type="button"
            onClick={() => onStartStage(selected, nextWave)}
            className={`min-h-[42px] px-4 rounded-2xl border-2 border-zinc-950 border-b-4 font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 active:translate-y-[1px] ${
              isBossWave
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-[#FFD21E] hover:bg-amber-400 text-zinc-950'
            }`}
          >
            {isCleared ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>
              {isCleared
                ? `Replay W${nextWave}`
                : isBossWave
                ? 'Fight Boss!'
                : `Start Wave ${nextWave}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
