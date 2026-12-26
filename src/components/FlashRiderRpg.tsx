import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Map as MapIcon,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { CourseItem, JlptLevel } from '../types/lms';
import {
  BOSS_STAGES,
  DEFAULT_RPG_SAVE,
  MONSTER_ROSTER,
  RIDER_AURAS,
  RIDER_SKILLS,
  RIDER_SKINS,
  RIDER_WEAPONS,
  countCourseProgress,
  getBossSpecies,
  isAuraUnlocked,
  isSkillUnlocked,
  isSkinUnlocked,
  isWeaponUnlocked,
  loadRpgSave,
  persistRpgSave,
  shuffleWaveEnemies,
  xpNeededForLevel,
  type BattlePrompt,
  type BossStage,
  type MonsterSpecies,
  type RiderAura,
  type RiderSkill,
  type RpgSaveData,
} from '../data/riderRpgData';
import { buildStagePrompt, preloadTierLibrary } from '../utils/rpgPromptPool';
import {
  RPG_H,
  RPG_W,
  drawRiderSprite,
  drawStageBackground,
  getEnemySlotPositions,
  renderBattleScene,
  type ActiveEnemyVisual,
  type BattleSceneState,
  type RpgParticle,
} from '../utils/riderSprites';
import { playRpgSfx } from '../utils/rpgAudio';
import { speakJapanese } from '../utils/japanese';
import { RpgWorldMap } from './RpgWorldMap';
import { RpgCodex } from './RpgCodex';

type RpgScreen =
  | 'title'
  | 'map'
  | 'bestiary'
  | 'glossary'
  | 'armory'
  | 'battle'
  | 'victory'
  | 'defeat';

interface PendingAction {
  kind: 'basic' | 'skill' | 'ultimate' | 'exclusive';
  skill?: RiderSkill;
  prompt: BattlePrompt;
}

interface FlashRiderRpgProps {
  completedLessons: Record<string, boolean>;
  allCourses?: CourseItem[];
  quizzesCompleted?: number;
  masteredKanjiCount: number;
  isVisible?: boolean;
  layoutMode?: 'mobile' | 'desktop';
  onLogStudyMinutes?: (mins: number) => void;
  onSaveHighScore?: (score: number) => void;
}

interface SpeechRecognitionAlt {
  transcript: string;
}
interface SpeechRecognitionRes {
  [index: number]: SpeechRecognitionAlt;
}
interface SpeechRecognitionEv {
  resultIndex: number;
  results: { length: number; [index: number]: SpeechRecognitionRes };
}
interface SpeechRecognitionInst {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEv) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechCtor = new () => SpeechRecognitionInst;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const PROMPT_DURATION_MS = 3000;

function spawnParticles(
  x: number,
  y: number,
  colors: string[],
  count: number,
  spread = 70
): RpgParticle[] {
  const list: RpgParticle[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const spd = 24 + Math.random() * spread;
    list.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 14,
      color: colors[i % colors.length],
      size: Math.random() > 0.5 ? 3 : 2,
      life: 0.42 + Math.random() * 0.28,
      maxLife: 0.7,
    });
  }
  return list;
}

const ELEMENT_LABEL: Record<string, string> = {
  fire: '火 Fire',
  water: '水 Water',
  river: '川 River',
  wood: '木 Wood',
  wind: '風 Wind',
  lightning: '電 Lightning',
  none: 'Neutral',
};

function buildWaveVisuals(list: MonsterSpecies[], isBossWave: boolean): ActiveEnemyVisual[] {
  const slots = getEnemySlotPositions(list.length);
  return list.map((sp, i) => ({
    uid: `${sp.id}-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
    species: sp,
    hp: sp.hpBase,
    maxHp: sp.hpBase,
    x: slots[i]?.x ?? 180,
    y: isBossWave ? 62 : slots[i]?.y ?? 70,
    hurt: 0,
    lunge: 0,
    rooted: false,
    defeated: false,
  }));
}

export const FlashRiderRpg: React.FC<FlashRiderRpgProps> = ({
  completedLessons,
  allCourses = [],
  quizzesCompleted = 0,
  isVisible = true,
  layoutMode = 'desktop',
  onLogStudyMinutes,
  onSaveHighScore,
}) => {
  const isMobile = layoutMode === 'mobile';
  const [screen, setScreen] = useState<RpgScreen>('title');
  const [save, setSave] = useState<RpgSaveData>(() =>
    typeof window !== 'undefined' ? loadRpgSave() : DEFAULT_RPG_SAVE
  );
  const [muted, setMuted] = useState(false);
  const [heroPortraitFailed, setHeroPortraitFailed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Battle state
  const [activeStage, setActiveStage] = useState<BossStage>(BOSS_STAGES[0]);
  const [wave, setWave] = useState<number>(1);
  const [riderHp, setRiderHp] = useState(110);
  const [riderMaxHp, setRiderMaxHp] = useState(110);
  const [riderSp, setRiderSp] = useState(70);
  const [riderMaxSp] = useState(70);
  const [gauge, setGauge] = useState(20);
  const [vulnerable, setVulnerable] = useState(false); // 2.5x damage taken on miss/timeout!
  const [auraActive, setAuraActive] = useState(false); // stays ON until wave/battle ends!
  const [unlockedBaitBanner, setUnlockedBaitBanner] = useState(false);
  const [enemiesUi, setEnemiesUi] = useState<ActiveEnemyVisual[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const [turn, setTurn] = useState<'player' | 'prompt' | 'anim' | 'enemy'>('player');
  const [battleLog, setBattleLog] = useState('Pick an action or speak a command!');
  const [commandTab, setCommandTab] = useState<'main' | 'skills'>('main');
  const [selectedUltId, setSelectedUltId] = useState<string>('ult-kamehame');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(PROMPT_DURATION_MS);
  const [lastAnswerNote, setLastAnswerNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [xpEarned, setXpEarned] = useState(0);
  const [leveledUp, setLeveledUp] = useState(false);
  const [waveBanner, setWaveBanner] = useState<string | null>(null);

  // Voice skills state (Web Speech API)
  const speechSupported = useMemo(() => Boolean(getSpeechCtor()), []);
  const [micActive, setMicActive] = useState(false);
  const [lastSpoken, setLastSpoken] = useState('');
  const recognitionRef = useRef<SpeechRecognitionInst | null>(null);
  const micDesiredRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const timeoutsRef = useRef<number[]>([]);
  const vulnerableRef = useRef(false);
  vulnerableRef.current = vulnerable;

  const courseProg = useMemo(
    () => countCourseProgress(completedLessons, allCourses, quizzesCompleted),
    [completedLessons, allCourses, quizzesCompleted]
  );

  const activeSkin = useMemo(
    () => RIDER_SKINS.find((s) => s.id === save.equippedSkinId) || RIDER_SKINS[0],
    [save.equippedSkinId]
  );

  const activeWeapon = useMemo(
    () => RIDER_WEAPONS.find((w) => w.id === save.equippedWeaponId) || RIDER_WEAPONS[0],
    [save.equippedWeaponId]
  );

  const equippedAura: RiderAura = useMemo(
    () => RIDER_AURAS.find((a) => a.id === save.equippedAuraId) || RIDER_AURAS[0],
    [save.equippedAuraId]
  );

  const auraActiveRef = useRef(false);
  auraActiveRef.current = auraActive;

  const activeWeaponPlus = save.weaponUpgrades[activeWeapon.id] || 0;
  const activePromptDurationMs = PROMPT_DURATION_MS + (auraActive ? equippedAura.timerBonusMs : 0);
  const computedMaxHp =
    110 + (save.level - 1) * 16 + activeSkin.bonusHp + Math.min(60, courseProg.totalDone * 2);
  const computedAtk =
    18 +
    (save.level - 1) * 4 +
    activeSkin.bonusAtk +
    activeWeapon.atkBonus +
    activeWeaponPlus * 4 +
    Math.min(25, Math.floor(courseProg.totalDone * 0.6));

  const sceneRef = useRef<BattleSceneState>({
    stage: BOSS_STAGES[0],
    skin: activeSkin,
    weapon: activeWeapon,
    enemies: [],
    selectedUid: null,
    time: 0,
    riderLunge: 0,
    riderLungeX: 140,
    riderHurt: 0,
    riderGuard: false,
    riderDefeated: false,
    riderDeathProgress: 0,
    activeAura: null,
    shake: 0,
    flash: 0,
    flashColor: '#FFFFFF',
    fx: null,
    particles: [],
    popups: [],
  });

  useEffect(() => {
    sceneRef.current.skin = activeSkin;
    sceneRef.current.weapon = activeWeapon;
    sceneRef.current.stage = activeStage;
    sceneRef.current.activeAura = auraActive ? equippedAura : null;
  }, [activeSkin, activeWeapon, activeStage, auraActive, equippedAura]);

  useEffect(() => {
    sceneRef.current.selectedUid = selectedUid;
  }, [selectedUid]);

  useEffect(() => {
    persistRpgSave(save);
  }, [save]);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timeoutsRef.current) window.clearTimeout(id);
    timeoutsRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timeoutsRef.current.push(id);
    return id;
  }, []);

  useEffect(() => () => clearScheduledTimers(), [clearScheduledTimers]);

  const recordEncounter = useCallback((speciesIds: string[]) => {
    setSave((prev) => {
      const merged = Array.from(new Set([...prev.encounteredMonsters, ...speciesIds]));
      if (merged.length === prev.encounteredMonsters.length) return prev;
      return { ...prev, encounteredMonsters: merged };
    });
  }, []);

  const recordDefeats = useCallback((speciesIds: string[]) => {
    setSave((prev) => {
      const counts = { ...prev.defeatedCounts };
      for (const id of speciesIds) counts[id] = (counts[id] || 0) + 1;
      return { ...prev, defeatedCounts: counts };
    });
  }, []);

  // Preview canvas loop
  useEffect(() => {
    if (!isVisible || (screen !== 'title' && screen !== 'armory')) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = RPG_W;
    canvas.height = RPG_H;

    let id = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.imageSmoothingEnabled = false;
      drawStageBackground(ctx, BOSS_STAGES[screen === 'title' ? 0 : 10], t);
      drawRiderSprite(ctx, 118, 56, activeSkin, activeWeapon, t, {
        aura: screen === 'armory' ? equippedAura : null,
      });
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [isVisible, screen, activeSkin, activeWeapon, equippedAura]);

  // Main 60fps Battle Canvas loop
  useEffect(() => {
    if (!isVisible || screen !== 'battle') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = RPG_W;
    canvas.height = RPG_H;

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const s = sceneRef.current;
      s.time += dt;

      s.riderLunge = Math.max(0, s.riderLunge - dt * 3.8);
      s.riderHurt = Math.max(0, s.riderHurt - dt * 2.5);
      if (s.riderDefeated) {
        s.riderDeathProgress = Math.min(1, s.riderDeathProgress + dt * 0.9);
      }
      s.shake = Math.max(0, s.shake - dt * 4.2);
      s.flash = Math.max(0, s.flash - dt * 3.6);

      for (const en of s.enemies) {
        en.lunge = Math.max(0, en.lunge - dt * 3.8);
        en.hurt = Math.max(0, en.hurt - dt * 2.6);
      }

      if (s.fx) {
        s.fx.timer -= dt;
        if (s.fx.timer <= 0) s.fx = null;
      }

      for (let i = s.particles.length - 1; i >= 0; i--) {
        const pt = s.particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 120 * dt;
        pt.life -= dt;
        if (pt.life <= 0) s.particles.splice(i, 1);
      }

      for (let i = s.popups.length - 1; i >= 0; i--) {
        const pop = s.popups[i];
        pop.y += pop.vy * dt;
        pop.vy *= 0.94;
        pop.life -= dt;
        if (pop.life <= 0) s.popups.splice(i, 1);
      }

      renderBattleScene(ctx, s);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isVisible, screen]);

  const startWaveBattle = (stage: BossStage, waveNumber: number) => {
    clearScheduledTimers();
    if (stage.tier !== 'KANA') {
      void preloadTierLibrary(stage.tier as JlptLevel);
    }

    const isBossWave = waveNumber >= stage.totalWaves;
    const list = isBossWave ? [getBossSpecies(stage)] : shuffleWaveEnemies(stage, waveNumber);
    const visuals = buildWaveVisuals(list, isBossWave);

    playRpgSfx('henshin', muted);
    setActiveStage(stage);
    setWave(waveNumber);
    setRiderMaxHp(computedMaxHp);
    setRiderHp(computedMaxHp);
    setRiderSp(riderMaxSp);
    setGauge(25);
    setVulnerable(false);
    setAuraActive(false);
    auraActiveRef.current = false;
    setUnlockedBaitBanner(false);
    setCombo(0);
    setTurn('player');
    setCommandTab('main');
    setPendingAction(null);
    setLastAnswerNote(null);
    setLeveledUp(false);

    const s = sceneRef.current;
    s.stage = stage;
    s.enemies = visuals;
    s.selectedUid = visuals[0]?.uid || null;
    s.riderLunge = 0;
    s.riderHurt = 0;
    s.riderGuard = false;
    s.riderDefeated = false;
    s.riderDeathProgress = 0;
    s.activeAura = null;
    s.fx = null;
    s.shake = 0;
    s.flash = 0;
    s.particles = [];
    s.popups = [];

    if (isBossWave) {
      s.shake = 0.85;
      s.flash = 0.45;
      s.flashColor = '#FEE2E2';
      setWaveBanner(`BOSS: ${list[0].jpName}!`);
      setBattleLog(`BOSS ${list[0].jpName}! Weak: ${ELEMENT_LABEL[stage.weakness]}.`);
    } else {
      setWaveBanner(`${stage.tier} W${waveNumber} · ${list.length} foe${list.length > 1 ? 's' : ''}!`);
      setBattleLog(`Wave ${waveNumber}/${stage.totalWaves}: ${list.length} wild monster${list.length > 1 ? 's' : ''}!`);
    }
    schedule(() => setWaveBanner(null), 1200);

    setEnemiesUi([...visuals]);
    setSelectedUid(visuals[0]?.uid || null);
    recordEncounter(list.map((sp) => sp.id));
    setScreen('battle');
  };

  const finishSingleWaveVictory = (
    stage: BossStage,
    waveNumber: number,
    defeatedSpecies: MonsterSpecies[],
    finalCombo: number,
    delayMs = 820
  ) => {
    playRpgSfx('victory', muted);
    const isBossWave = waveNumber >= stage.totalWaves;
    const xEarned = isBossWave
      ? stage.xpReward
      : Math.round(stage.xpReward * 0.45 + defeatedSpecies.length * 10);

    setXpEarned(xEarned);

    setSave((prev) => {
      let nextXp = prev.xp + xEarned;
      let nextLv = prev.level;
      let didLv = false;
      while (nextXp >= xpNeededForLevel(nextLv)) {
        nextXp -= xpNeededForLevel(nextLv);
        nextLv += 1;
        didLv = true;
      }
      setLeveledUp(didLv);

      const nextCleared =
        isBossWave && !prev.clearedStages.includes(stage.id)
          ? [...prev.clearedStages, stage.id]
          : prev.clearedStages;

      const curProg = prev.areaWaveProgress[stage.id] || 1;
      const nextWaveNum = isBossWave
        ? 1
        : Math.min(stage.totalWaves, Math.max(curProg, waveNumber + 1));

      return {
        ...prev,
        level: nextLv,
        xp: nextXp,
        clearedStages: nextCleared,
        areaWaveProgress: { ...prev.areaWaveProgress, [stage.id]: nextWaveNum },
        bestCombo: Math.max(prev.bestCombo, finalCombo),
        totalWins: prev.totalWins + 1,
      };
    });

    onLogStudyMinutes?.(3);
    onSaveHighScore?.(stage.id * 30 + waveNumber * 20 + finalCombo * 15);
    schedule(() => {
      sceneRef.current.fx = null;
      sceneRef.current.shake = 0;
      sceneRef.current.flash = 0;
      setScreen('victory');
    }, delayMs);
  };

  const runEnemyTeamTurn = useCallback(
    (startingRiderHp: number, guarding: boolean, forceVuln?: boolean) => {
      setTurn('enemy');
      sceneRef.current.riderGuard = guarding;

      const living = sceneRef.current.enemies.filter((e) => !e.defeated);
      if (living.length === 0) {
        sceneRef.current.riderGuard = false;
        setTurn('player');
        return;
      }

      const isVuln = forceVuln ?? vulnerableRef.current;
      let runningHp = startingRiderHp;

      const stepAttack = (idx: number) => {
        if (idx >= living.length) {
          schedule(() => {
            sceneRef.current.riderGuard = false;
            setTurn('player');
          }, 320);
          return;
        }
        const foe = living[idx];
        if (foe.defeated) {
          stepAttack(idx + 1);
          return;
        }
        if (foe.rooted) {
          foe.rooted = false;
          setEnemiesUi([...sceneRef.current.enemies]);
          setBattleLog(`${foe.species.jpName} is rooted by 木! Turn skipped.`);
          schedule(() => stepAttack(idx + 1), 420);
          return;
        }

        foe.lunge = 1;
        const rawDmg = foe.species.atkBase + Math.floor(Math.random() * 4);
        const vulnMult = isVuln ? 2.5 : 1;
        const guardMult = guarding ? 0.42 : 1;
        const auraDefMult = auraActiveRef.current ? equippedAura.defMult : 1;
        const dmg = Math.max(2, Math.round(rawDmg * vulnMult * guardMult * auraDefMult));

        runningHp = Math.max(0, runningHp - dmg);
        sceneRef.current.riderHurt = 1;
        sceneRef.current.shake = isVuln ? 1.25 : guarding ? 0.25 : 0.65;
        sceneRef.current.particles.push(
          ...spawnParticles(56, 72, isVuln ? ['#DC2626', '#FEF08A', '#FFFFFF'] : ['#EF4444', '#FFFFFF'], 10, 52)
        );
        sceneRef.current.popups.push({
          x: 56,
          y: 44,
          vy: -38,
          text: isVuln ? `2.5x -${dmg}!` : guarding ? `BLK -${dmg}` : `-${dmg}`,
          color: isVuln ? '#EF4444' : guarding ? '#38BDF8' : '#FDA4AF',
          life: 0.9,
          maxLife: 0.9,
          big: isVuln,
        });
        playRpgSfx(guarding ? 'guard' : 'hurt', muted);
        setRiderHp(runningHp);
        setGauge((g) => Math.min(100, g + 10));
        setBattleLog(
          isVuln
            ? `PENALTY 2.5×! ${foe.species.jpName} slammed you for ${dmg} DMG!`
            : guarding
            ? `Blocked ${foe.species.jpName}! (-${dmg})`
            : `${foe.species.jpName} hit for ${dmg} DMG!`
        );

        if (runningHp <= 0) {
          sceneRef.current.riderDefeated = true;
          sceneRef.current.riderDeathProgress = 0.02;
          sceneRef.current.activeAura = null;
          sceneRef.current.shake = 1.4;
          sceneRef.current.flash = 0.55;
          sceneRef.current.flashColor = '#DC2626';
          sceneRef.current.particles.push(
            ...spawnParticles(56, 74, ['#FFD21E', '#EF4444', '#FFFFFF'], 22, 85)
          );
          playRpgSfx('defeat', muted);
          schedule(() => setScreen('defeat'), 1550);
          return;
        }
        schedule(() => stepAttack(idx + 1), 380);
      };

      schedule(() => stepAttack(0), 380);
    },
    [equippedAura.defMult, muted, schedule]
  );

  const handleFailedPrompt = useCallback(
    (reason: string, action: PendingAction) => {
      speakJapanese(action.prompt.speakText);
      setCombo(0);
      setVulnerable(true);
      vulnerableRef.current = true;
      setLastAnswerNote({
        ok: false,
        text: `${reason} Answer: ${action.prompt.answer} · Attack FAILED · 2.5× DMG taken!`,
      });
      sceneRef.current.popups.push({
        x: 56,
        y: 36,
        vy: -30,
        text: 'FAIL! 2.5x',
        color: '#EF4444',
        life: 1.0,
        maxLife: 1.0,
        big: true,
      });
      sceneRef.current.shake = 0.7;
      playRpgSfx('hurt', muted);
      setPendingAction(null);
      setCommandTab('main');
      setTurn('anim');
      setBattleLog(`${reason} Attack failed! Monsters now deal 2.5× DMG this wave!`);
      schedule(() => runEnemyTeamTurn(riderHp, false, true), 750);
    },
    [muted, riderHp, runEnemyTeamTurn, schedule]
  );

  // Countdown timer on every question prompt (3.0s base + Emerald Gale Aura bonus!)
  useEffect(() => {
    if (screen !== 'battle' || turn !== 'prompt' || !pendingAction) return;
    setTimeLeftMs(activePromptDurationMs);
    const start = performance.now();
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, activePromptDurationMs - (performance.now() - start));
      setTimeLeftMs(remaining);
      if (remaining <= 0) {
        window.clearInterval(interval);
        handleFailedPrompt("TIME'S UP!", pendingAction);
      }
    }, 50);
    return () => window.clearInterval(interval);
  }, [screen, turn, pendingAction, handleFailedPrompt, activePromptDurationMs]);

  const triggerActionPrompt = useCallback(
    (kind: PendingAction['kind'], skill?: RiderSkill) => {
      if (turn !== 'player') return;
      playRpgSfx('select', muted);
      if (kind === 'skill' && skill && riderSp < skill.spCost) {
        setBattleLog(`Need ${skill.spCost} SP for ${skill.kanji} ${skill.name}!`);
        return;
      }
      if ((kind === 'ultimate' || kind === 'exclusive') && gauge < 100) {
        setBattleLog('Charge your Belt Gauge to 100% first!');
        return;
      }
      const prompt = buildStagePrompt(activeStage);
      setPendingAction({ kind, skill, prompt });
      setTimeLeftMs(activePromptDurationMs);
      setLastAnswerNote(null);
      setTurn('prompt');
    },
    [activePromptDurationMs, activeStage, gauge, muted, riderSp, turn]
  );

  // Permanent-until-wave-end Aura activation!
  const handleActivateAura = useCallback(() => {
    if (turn !== 'player' || auraActiveRef.current) return;
    setAuraActive(true);
    auraActiveRef.current = true;
    sceneRef.current.activeAura = equippedAura;
    sceneRef.current.shake = 0.9;
    sceneRef.current.flash = 0.48;
    sceneRef.current.flashColor = equippedAura.secondaryColor;
    sceneRef.current.particles.push(
      ...spawnParticles(
        56,
        74,
        [equippedAura.primaryColor, equippedAura.secondaryColor, equippedAura.lightningColor],
        24,
        92
      )
    );
    sceneRef.current.popups.push({
      x: 56,
      y: 34,
      vy: -26,
      text: 'AURA ON!',
      color: equippedAura.primaryColor,
      life: 1.2,
      maxLife: 1.2,
      big: true,
    });
    playRpgSfx('henshin', muted);
    playRpgSfx('lightning', muted);
    setBattleLog(`${equippedAura.name} ON until battle ends! ${equippedAura.jpName}`);
  }, [equippedAura, muted, turn]);

  const handleGuard = useCallback(() => {
    if (turn !== 'player') return;
    playRpgSfx('guard', muted);
    const spGain = 24;
    const heal = Math.round(riderMaxHp * 0.14);
    const nextHp = Math.min(riderMaxHp, riderHp + heal);
    setRiderSp((s) => Math.min(riderMaxSp, s + spGain));
    setRiderHp(nextHp);
    setGauge((g) => Math.min(100, g + 18));
    sceneRef.current.riderGuard = true;
    sceneRef.current.popups.push({
      x: 56,
      y: 44,
      vy: -32,
      text: `+${heal} HP / +SP`,
      color: '#4ADE80',
      life: 0.85,
      maxLife: 0.85,
    });
    setBattleLog(`Guard! Recovered ${heal} HP & ${spGain} SP.`);
    runEnemyTeamTurn(nextHp, true);
  }, [muted, riderHp, riderMaxHp, riderMaxSp, runEnemyTeamTurn, turn]);

  const resolvePlayerAnswer = useCallback(
    (picked: string) => {
      if (!pendingAction || turn !== 'prompt') return;
      const isCorrect = picked === pendingAction.prompt.answer;
      if (!isCorrect) {
        handleFailedPrompt('WRONG!', pendingAction);
        return;
      }

      speakJapanese(pendingAction.prompt.speakText);
      setLastAnswerNote({
        ok: true,
        text: `CRITICAL! ${pendingAction.prompt.question} = ${pendingAction.prompt.answer}`,
      });

      const nextCombo = combo + 1;
      setCombo(nextCombo);
      const auraOn = auraActiveRef.current;
      const critMult = 1.25 + activeWeapon.critBonus * 0.6 + (auraOn ? equippedAura.critBonus : 0);
      const auraAtkMult = auraOn ? equippedAura.atkMult : 1;
      const auraSkillMult = auraOn ? equippedAura.skillMult : 1;
      const effectiveAtk = Math.round(computedAtk * auraAtkMult);
      const s = sceneRef.current;

      const living = s.enemies.filter((e) => !e.defeated);
      const primaryTarget = living.find((e) => e.uid === selectedUid) || living[0];
      if (!primaryTarget) return;

      let nextRiderHp = riderHp;
      const defeatedThisHit: string[] = [];

      const applyHit = (enemy: ActiveEnemyVisual, dmgAmount: number, color: string, big = false) => {
        enemy.hp = Math.max(0, enemy.hp - dmgAmount);
        enemy.hurt = 1;
        s.popups.push({
          x: enemy.x,
          y: enemy.y - 26,
          vy: -42,
          text: big ? `CRIT ${dmgAmount}!` : `${dmgAmount}`,
          color,
          life: 0.92,
          maxLife: 0.92,
          big,
        });
        if (enemy.hp <= 0 && !enemy.defeated) {
          enemy.defeated = true;
          defeatedThisHit.push(enemy.species.id);
          s.particles.push(
            ...spawnParticles(
              enemy.x,
              enemy.y,
              [enemy.species.primaryColor, '#FFD21E', '#FFFFFF'],
              14,
              72
            )
          );
        }
      };

      s.riderLunge = 1;
      s.riderLungeX = primaryTarget.x;
      s.shake = 1.0;
      s.flash = 0.36;

      if (pendingAction.kind === 'basic') {
        const isDual =
          activeWeapon.mode === 'dual' ||
          activeWeapon.mode === 'thunder' ||
          activeWeapon.mode === 'bait_dual';
        const dmg = Math.round(effectiveAtk * critMult * (isDual ? 1.12 : 1));
        s.flashColor = isDual ? '#38BDF8' : '#FFD21E';
        s.fx = {
          element: isDual ? 'dual' : 'slash',
          kanji: isDual ? '双' : undefined,
          color: '#D97706',
          accent: '#FEF08A',
          timer: 0.44,
          duration: 0.44,
          targets: [{ x: primaryTarget.x, y: primaryTarget.y }],
        };
        applyHit(primaryTarget, dmg, '#FFD21E', true);
        playRpgSfx(isDual ? 'dualSlash' : 'slash', muted);
        playRpgSfx('crit', muted);
        const spPlus = 12 + (auraOn ? equippedAura.spRegenBonus : 0);
        setRiderSp((sp) => Math.min(riderMaxSp, sp + spPlus));
        setGauge((g) => Math.min(100, g + 25));
        setBattleLog(`${activeWeapon.name}! ${dmg} DMG to ${primaryTarget.species.jpName}.`);
      } else if (pendingAction.kind === 'skill' && pendingAction.skill) {
        const sk = pendingAction.skill;
        setRiderSp((sp) => Math.max(0, sp - sk.spCost + (auraOn ? equippedAura.spRegenBonus : 0)));
        s.flashColor = sk.accent;

        if (sk.isCombo && sk.comboKind) {
          s.shake = 1.45;
          s.flash = 0.5;
          s.fx = {
            element: sk.comboKind,
            kanji: sk.kanji,
            color: sk.color,
            accent: sk.accent,
            timer: 0.92,
            duration: 0.92,
            targets: living.map((e) => ({ x: e.x, y: e.y })),
          };
          for (const en of living) {
            const weakMult = en.species.weakness === sk.element ? 1.32 : 1;
            const dmg = Math.round(effectiveAtk * auraSkillMult * sk.power * critMult * weakMult);
            applyHit(en, dmg, weakMult > 1 ? '#FFD21E' : sk.accent, true);
            if (sk.comboKind === 'shinryu') {
              en.rooted = true;
            }
            s.particles.push(
              ...spawnParticles(
                en.x,
                en.y,
                [sk.color, sk.secondaryColor || sk.accent, '#FFFFFF'],
                12,
                78
              )
            );
          }
          if (sk.comboKind === 'shinryu') {
            nextRiderHp = Math.min(riderMaxHp, riderHp + 24);
            setRiderHp(nextRiderHp);
            setBattleLog(`${sk.kanji} ${sk.name}! Rooted all ${living.length} foes & +24 HP!`);
          } else {
            setBattleLog(`COMBO ${sk.kanji} ${sk.name}! Swept all ${living.length} foes!`);
          }
          playRpgSfx(
            sk.comboKind === 'enpuu'
              ? 'fire'
              : sk.comboKind === 'raiu'
              ? 'lightning'
              : sk.comboKind === 'shinryu'
              ? 'wood'
              : 'water',
            muted
          );
          playRpgSfx('crit', muted);
        } else if (sk.element === 'water' || sk.element === 'wind') {
          s.fx = {
            element: sk.element,
            kanji: sk.kanji,
            color: sk.color,
            accent: sk.accent,
            timer: 0.65,
            duration: 0.65,
            targets: living.map((e) => ({ x: e.x, y: e.y })),
          };
          for (const en of living) {
            const weakMult = sk.element === en.species.weakness ? 1.32 : 1;
            const dmg = Math.round(effectiveAtk * auraSkillMult * sk.power * critMult * weakMult);
            applyHit(en, dmg, weakMult > 1 ? '#FFD21E' : sk.accent, true);
          }
          setBattleLog(`${sk.kanji} ${sk.name}! Swept ALL ${living.length} foes!`);
        } else if (sk.element === 'river') {
          const hitTargets: { x: number; y: number }[] = [];
          for (let h = 0; h < 3; h++) {
            const alive = s.enemies.filter((e) => !e.defeated);
            if (alive.length === 0) break;
            const pick = alive[h % alive.length];
            const weakMult = pick.species.weakness === 'river' ? 1.32 : 1;
            applyHit(
              pick,
              Math.round(effectiveAtk * auraSkillMult * sk.power * 0.62 * critMult * weakMult),
              '#93C5FD',
              true
            );
            hitTargets.push({ x: pick.x, y: pick.y });
          }
          s.fx = {
            element: 'river',
            kanji: '川',
            color: sk.color,
            accent: sk.accent,
            timer: 0.65,
            duration: 0.65,
            targets: hitTargets,
          };
          setBattleLog('川 River Rush! 3 rushing current strikes!');
        } else if (sk.element === 'fire') {
          const weakMain = primaryTarget.species.weakness === 'fire' ? 1.32 : 1;
          const mainDmg = Math.round(effectiveAtk * auraSkillMult * sk.power * critMult * weakMain);
          applyHit(primaryTarget, mainDmg, '#FEF08A', true);
          for (const sp of living.filter((e) => e.uid !== primaryTarget.uid)) {
            applyHit(sp, Math.round(mainDmg * 0.45), '#FB923C', false);
          }
          s.fx = {
            element: 'fire',
            kanji: '火',
            color: sk.color,
            accent: sk.accent,
            timer: 0.65,
            duration: 0.65,
            targets: living.map((e) => ({ x: e.x, y: e.y })),
          };
          setBattleLog(`火 Flame Slash! ${mainDmg} DMG + ember splash!`);
        } else {
          const weakMult = primaryTarget.species.weakness === 'wood' ? 1.32 : 1;
          const dmg = Math.round(effectiveAtk * auraSkillMult * sk.power * critMult * weakMult);
          primaryTarget.rooted = true;
          applyHit(primaryTarget, dmg, '#86EFAC', true);
          nextRiderHp = Math.min(riderMaxHp, riderHp + 20);
          setRiderHp(nextRiderHp);
          s.fx = {
            element: 'wood',
            kanji: '木',
            color: sk.color,
            accent: sk.accent,
            timer: 0.65,
            duration: 0.65,
            targets: [{ x: primaryTarget.x, y: primaryTarget.y }],
          };
          setBattleLog(`木 Root Bind! ${dmg} DMG · rooted foe & +20 HP!`);
        }
        if (!sk.isCombo) {
          playRpgSfx(
            sk.element === 'fire'
              ? 'fire'
              : sk.element === 'water'
              ? 'water'
              : sk.element === 'river'
              ? 'river'
              : sk.element === 'wood'
              ? 'wood'
              : 'wind',
            muted
          );
        }
        setGauge((g) => Math.min(100, g + 26));
      } else if (pendingAction.kind === 'exclusive') {
        const ult =
          pendingAction.skill ||
          RIDER_SKILLS.find((x) => x.id === selectedUltId) ||
          RIDER_SKILLS.find((x) => x.id === 'skill-exclusive-nbolt')!;
        const kind = ult.ultimateKind || 'exclusive';
        setGauge(0);
        setRiderSp((sp) => Math.max(0, sp - 16));
        s.shake = 1.95;
        s.flash = 0.65;
        s.flashColor = ult.accent;
        s.fx = {
          element: kind,
          kanji: ult.kanji,
          color: ult.color,
          accent: ult.accent,
          timer: 1.45,
          duration: 1.45,
          targets: living.map((e) => ({ x: e.x, y: e.y })),
        };
        for (const en of living) {
          const weakBoost =
            ult.element !== 'none' && en.species.weakness === ult.element ? 1.32 : 1.0;
          const dmg = Math.round(effectiveAtk * auraSkillMult * ult.power * critMult * weakBoost);
          applyHit(en, dmg, ult.accent, true);
          s.particles.push(
            ...spawnParticles(
              en.x,
              en.y,
              [ult.color, ult.secondaryColor || ult.accent, '#FFFFFF'],
              18,
              95
            )
          );
        }
        playRpgSfx(
          ult.element === 'fire'
            ? 'fire'
            : ult.element === 'water'
            ? 'water'
            : ult.element === 'wind'
            ? 'wind'
            : 'lightning',
          muted
        );
        playRpgSfx('crit', muted);
        setBattleLog(`OVERDRIVE!! ${ult.kanji} ${ult.name.toUpperCase()}!!`);
      } else {
        setGauge(0);
        s.flashColor = '#FEF08A';
        s.fx = {
          element: 'kick',
          kanji: '電',
          color: '#D97706',
          accent: '#FFFFFF',
          timer: 0.75,
          duration: 0.75,
          targets: [{ x: primaryTarget.x, y: primaryTarget.y }],
        };
        const dmg = Math.round(effectiveAtk * auraSkillMult * 1.75 * critMult);
        applyHit(primaryTarget, dmg, '#FFD21E', true);
        playRpgSfx('lightning', muted);
        setBattleLog(`Spark Kick! ${dmg} DMG!`);
      }

      if (defeatedThisHit.length > 0) recordDefeats(defeatedThisHit);

      const remaining = s.enemies.filter((e) => !e.defeated);
      setEnemiesUi([...s.enemies]);
      setSelectedUid(remaining[0]?.uid || null);
      setPendingAction(null);
      setCommandTab('main');
      setTurn('anim');

      const waitMs =
        pendingAction.kind === 'exclusive'
          ? 1620
          : pendingAction.skill?.isCombo
          ? 1050
          : 820;
      if (remaining.length === 0) {
        finishSingleWaveVictory(
          activeStage,
          wave,
          s.enemies.map((e) => e.species),
          nextCombo,
          waitMs
        );
      } else {
        schedule(() => runEnemyTeamTurn(nextRiderHp, false), waitMs);
      }
    },
    [
      activeStage,
      activeWeapon.critBonus,
      activeWeapon.mode,
      activeWeapon.name,
      combo,
      computedAtk,
      equippedAura.atkMult,
      equippedAura.critBonus,
      equippedAura.skillMult,
      equippedAura.spRegenBonus,
      handleFailedPrompt,
      muted,
      pendingAction,
      recordDefeats,
      riderHp,
      riderMaxHp,
      riderMaxSp,
      runEnemyTeamTurn,
      schedule,
      selectedUid,
      selectedUltId,
      turn,
      wave,
    ]
  );

  // Hands-free Voice Command Parser!
  const handleVoiceTranscript = useCallback(
    (raw: string) => {
      const text = raw.trim().toLowerCase();
      if (!text) return;
      setLastSpoken(raw.trim());

      if (turn === 'prompt' && pendingAction) {
        const hit = pendingAction.prompt.options.find(
          (opt) => text.includes(opt.toLowerCase()) || opt.toLowerCase() === text
        );
        if (hit) resolvePlayerAnswer(hit);
        return;
      }

      if (turn !== 'player') return;

      const castSkillById = (id: string) => {
        const sk = RIDER_SKILLS.find((s) => s.id === id);
        if (!sk) return;
        if (sk.isExclusive) setSelectedUltId(sk.id);
        triggerActionPrompt(sk.isExclusive ? 'exclusive' : 'skill', sk);
      };

      if (/yami|やみ|闇|dark|eclipse|kegelapan/.test(text)) castSkillById('ult-darkness');
      else if (/tsuki|つき|月|moon|sabit/.test(text)) castSkillById('ult-moon');
      else if (/taiyou|たいよう|日輪|sun|matahari|solar/.test(text)) castSkillById('ult-sun');
      else if (/honoo|ほのお|炎呼|flame breath|nafas api/.test(text)) castSkillById('ult-flame-breath');
      else if (/raikoku|らいこく|雷呼|thunder breath|nafas petir/.test(text)) castSkillById('ult-thunder-breath');
      else if (/senkou|せんこう|閃呼|flash breath|nafas kilat/.test(text)) castSkillById('ult-flash-breath');
      else if (/kosei|こせい|個性|quirk|smash/.test(text)) castSkillById('ult-quirk');
      else if (/kame|かめ|亀波|wave beam/.test(text)) castSkillById('ult-kamehame');
      else if (/meteor|ryuusei|りゅうせい|星墜|bintang/.test(text)) castSkillById('ult-meteor');
      else if (/hyouryuu|ひょうりゅう|氷龍|ice|frost|blizzard/.test(text)) castSkillById('ult-ice');
      else if (/enpuu|えんぷう|炎風|inferno|gale/.test(text)) castSkillById('skill-combo-enpuu');
      else if (/raiu|らいう|嵐雷|storm/.test(text)) castSkillById('skill-combo-raiu');
      else if (/shinryu|しんりゅう|森川|verdant|bloom/.test(text)) castSkillById('skill-combo-shinryu');
      else if (/jouki|じょうき|蒸気|steam|mirage/.test(text)) castSkillById('skill-combo-jouki');
      else if (/kawa|かわ|川|river/.test(text)) castSkillById('skill-kawa');
      else if (/mizu|みず|水|water/.test(text)) castSkillById('skill-mizu');
      else if (/kaze|かぜ|風|wind/.test(text)) castSkillById('skill-kaze');
      else if (/(^|\s)hi(\s|$)|ひ|火|fire|flame/.test(text)) castSkillById('skill-hi');
      else if (/(^|\s)ki(\s|$)|き|木|wood|tree/.test(text)) castSkillById('skill-ki');
      else if (/ikazuchi|いかずち|雷|thunder|bolt|overdrive|den/.test(text)) {
        if (gauge >= 100) {
          triggerActionPrompt('exclusive');
        } else {
          setBattleLog(`Belt ${gauge}% — need 100% for Overdrive!`);
        }
      } else if (/aura|オーラ|super|power up|henshin/.test(text)) handleActivateAura();
      else if (/guard|defend|block|まも|ガード/.test(text)) handleGuard();
      else if (/slash|attack|strike|斬|スラッシュ|こうげき/.test(text)) {
        triggerActionPrompt('basic');
      }
    },
    [gauge, handleActivateAura, handleGuard, pendingAction, resolvePlayerAnswer, triggerActionPrompt, turn]
  );

  const voiceHandlerRef = useRef(handleVoiceTranscript);
  voiceHandlerRef.current = handleVoiceTranscript;

  const stopVoiceMic = useCallback(() => {
    micDesiredRef.current = false;
    setMicActive(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore stop errors
    }
    recognitionRef.current = null;
  }, []);

  const toggleVoiceMic = useCallback(() => {
    if (micActive) {
      stopVoiceMic();
      return;
    }
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      setBattleLog('Voice mic not supported in this browser.');
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'ja-JP';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const phrase = ev.results[i]?.[0]?.transcript || '';
          if (phrase) voiceHandlerRef.current(phrase);
        }
      };
      rec.onerror = () => {
        // non-fatal; keep button state graceful
      };
      rec.onend = () => {
        if (micDesiredRef.current) {
          try {
            rec.start();
          } catch {
            setMicActive(false);
            micDesiredRef.current = false;
          }
        }
      };
      micDesiredRef.current = true;
      recognitionRef.current = rec;
      rec.start();
      setMicActive(true);
      setBattleLog('Voice Mic ON! Say "KAWA", "HI", "MIZU", "SLASH" or "GUARD"!');
    } catch {
      setBattleLog('Could not access microphone.');
    }
  }, [micActive, stopVoiceMic]);

  useEffect(() => {
    if (screen !== 'battle' && micActive) stopVoiceMic();
  }, [screen, micActive, stopVoiceMic]);

  useEffect(() => () => stopVoiceMic(), [stopVoiceMic]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (turn !== 'player' && turn !== 'prompt') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * RPG_W;
    const clickY = ((e.clientY - rect.top) / rect.height) * RPG_H;
    const living = sceneRef.current.enemies.filter((en) => !en.defeated);
    let closest: ActiveEnemyVisual | null = null;
    let bestDist = 42;
    for (const en of living) {
      const d = Math.hypot(en.x - clickX, en.y - clickY);
      if (d < bestDist) {
        bestDist = d;
        closest = en;
      }
    }
    if (closest) {
      setSelectedUid(closest.uid);
      playRpgSfx('select', muted);
    }
  };

  const pixelFont = { fontFamily: '"Silkscreen", "JetBrains Mono", monospace' };
  const discoveredCount = MONSTER_ROSTER.filter(
    (m) => save.encounteredMonsters.includes(m.id) || (save.defeatedCounts[m.id] || 0) > 0
  ).length;
  const standardSkills = RIDER_SKILLS.filter((s) => !s.isExclusive && !s.isCombo);
  const comboSkills = RIDER_SKILLS.filter((s) => s.isCombo);
  const ultimateSkills = RIDER_SKILLS.filter((s) => s.isExclusive);
  const activeUlt =
    ultimateSkills.find((s) => s.id === selectedUltId) || ultimateSkills[0];

  const headerBar = (
    <div className="space-y-2 pb-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {screen !== 'title' && (
            <button
              type="button"
              onClick={() => {
                clearScheduledTimers();
                sceneRef.current.fx = null;
                sceneRef.current.particles = [];
                sceneRef.current.popups = [];
                sceneRef.current.shake = 0;
                sceneRef.current.flash = 0;
                setScreen(screen === 'battle' ? 'map' : 'title');
              }}
              aria-label="Back"
              className="w-9 h-9 rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 text-zinc-900 flex items-center justify-center shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <div style={pixelFont} className="text-xs sm:text-sm font-bold text-zinc-950 truncate">
              FLASH RIDER 0→N1
            </div>
            <div className="text-[11px] text-zinc-500 tabular-nums truncate">
              Lv.{save.level} · {save.clearedStages.length}/{BOSS_STAGES.length} cleared · Zukan {discoveredCount}/{MONSTER_ROSTER.length}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="w-9 h-9 rounded-xl bg-white border border-zinc-200 hover:border-zinc-950 text-zinc-800 flex items-center justify-center shrink-0"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {screen !== 'battle' && (
        <div className="grid grid-cols-4 gap-1">
          {[
            { id: 'map' as const, label: 'Map', icon: <MapIcon className="w-3.5 h-3.5" /> },
            { id: 'armory' as const, label: 'Armory', icon: <Swords className="w-3.5 h-3.5" /> },
            { id: 'bestiary' as const, label: 'Book', icon: <BookOpen className="w-3.5 h-3.5" /> },
            { id: 'glossary' as const, label: 'Kanji', icon: <Sparkles className="w-3.5 h-3.5" /> },
          ].map((nav) => {
            const active = screen === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => {
                  playRpgSfx('select', muted);
                  setScreen(nav.id);
                }}
                className={`min-h-[40px] rounded-xl text-[10px] font-extrabold border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'bg-zinc-950 border-zinc-950 text-[#FFD21E]'
                    : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-950'
                }`}
              >
                {nav.icon}
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  // TITLE SCREEN
  if (screen === 'title') {
    return (
      <div className="space-y-3 pb-4">
        {headerBar}

        <div className="rounded-3xl bg-[#11110E] border-2 border-zinc-950 p-4 space-y-4 text-white overflow-hidden">
          <div className={`grid ${isMobile ? 'grid-cols-1' : 'grid-cols-12'} gap-4 items-center`}>
            <div className={isMobile ? '' : 'col-span-7'}>
              <div className="relative rounded-2xl overflow-hidden border-2 border-[#FFD21E]/70 bg-zinc-900">
                <canvas
                  ref={previewCanvasRef}
                  className="w-full h-auto block"
                  style={{ imageRendering: 'pixelated' }}
                />
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[10px] font-bold bg-black/65 px-2.5 py-1 rounded-lg text-[#FFD21E]">
                  <span style={pixelFont}>{activeSkin.name}</span>
                  <span className="text-white/90">
                    {activeWeapon.name} {activeWeaponPlus > 0 ? `+${activeWeaponPlus}` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className={`${isMobile ? 'flex items-center gap-3' : 'col-span-5 space-y-3'}`}>
              {!heroPortraitFailed && (
                <div
                  className={`${
                    isMobile ? 'w-20 h-24' : 'w-full h-44'
                  } rounded-2xl bg-white overflow-hidden border-2 border-[#FFD21E] shrink-0`}
                >
                  <img
                    src="/assets/aistudio/image_787da845_2abbac01.jpg"
                    alt="Flash Rider hero"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroPortraitFailed(true)}
                    className="w-full h-full object-contain object-top bg-white"
                  />
                </div>
              )}

              <div className="space-y-1.5 min-w-0">
                <div style={pixelFont} className="text-lg font-bold text-[#FFD21E] leading-tight">
                  0 → N1 Odyssey
                </div>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  <strong className="text-white">27 Islands · 135 Levels</strong> (Kana → N5 → N1). All blades, armor, Auras, and <strong className="text-[#FFD21E]">Combinational Skills</strong> are unlocked and ready to play!
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                playRpgSfx('select', muted);
                setScreen('map');
              }}
              className="min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-b-4 border-amber-700 text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-1.5 active:translate-y-[1px]"
            >
              <MapIcon className="w-4 h-4" />
              <span>World Map (135)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playRpgSfx('select', muted);
                setScreen('armory');
              }}
              className="min-h-[46px] rounded-2xl bg-zinc-800 hover:bg-zinc-700 border-b-4 border-zinc-950 text-white font-extrabold text-xs flex items-center justify-center gap-1.5"
            >
              <Swords className="w-4 h-4 text-[#FFD21E]" />
              <span>All Gear &amp; Auras</span>
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-zinc-200 p-3.5 space-y-2">
          <div className="text-xs font-extrabold text-zinc-950">Ready to Play Immediately</div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl p-2 border bg-emerald-50 border-emerald-300 text-emerald-900">
              <div className="font-extrabold">{RIDER_WEAPONS.length} Blades &amp; Weapons</div>
              <div>All equipped &amp; swappable</div>
            </div>
            <div className="rounded-xl p-2 border bg-amber-50 border-amber-300 text-amber-950">
              <div className="font-extrabold">{RIDER_AURAS.length} Goku-Style Auras</div>
              <div>10 colors · all battle</div>
            </div>
            <div className="rounded-xl p-2 border bg-sky-50 border-sky-300 text-sky-950">
              <div className="font-extrabold">5 Elements + 4 Combos</div>
              <div>炎風 · 嵐雷 · 森川 · 蒸気</div>
            </div>
            <div className="rounded-xl p-2 border bg-rose-50 border-rose-300 text-rose-950">
              <div className="font-extrabold">{ultimateSkills.length} Overdrive Themes</div>
              <div>闇滅 · 月牙 · 日輪 · 亀波…</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // WORLD MAP
  if (screen === 'map') {
    return (
      <div className="space-y-3 pb-4">
        {headerBar}
        <RpgWorldMap save={save} onStartStage={startWaveBattle} />
      </div>
    );
  }

  // BESTIARY & GLOSSARY
  if (screen === 'bestiary' || screen === 'glossary') {
    return (
      <div className="space-y-3 pb-4">
        {headerBar}
        <RpgCodex
          key={screen}
          encounteredIds={save.encounteredMonsters}
          defeatedCounts={save.defeatedCounts}
          initialTab={screen}
          layoutMode={layoutMode}
        />
      </div>
    );
  }

  // ARMORY
  if (screen === 'armory') {
    return (
      <div className="space-y-4 pb-6">
        {headerBar}

        <div className="rounded-3xl bg-[#11110E] border-2 border-zinc-950 p-3 space-y-2">
          <div className="rounded-2xl overflow-hidden border border-[#FFD21E]/50">
            <canvas
              ref={previewCanvasRef}
              className="w-full h-auto block"
              style={{ imageRendering: 'pixelated' }}
            />
          </div>
          <div className="flex items-center justify-between px-1 text-xs text-white">
            <span className="font-bold text-[#FFD21E]">{activeSkin.name}</span>
            <span className="text-zinc-300">
              {activeWeapon.name} {activeWeaponPlus > 0 ? `+${activeWeaponPlus}` : ''}
            </span>
            <span className="font-mono tabular-nums text-emerald-300">
              ATK {computedAtk} · HP {computedMaxHp}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-extrabold text-zinc-950">All Weapons &amp; Blades ({RIDER_WEAPONS.length})</h3>
          <div className={isMobile ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
            {RIDER_WEAPONS.map((w) => {
              const unlocked = isWeaponUnlocked(w, save, courseProg);
              const equipped = save.equippedWeaponId === w.id;
              const plus = save.weaponUpgrades[w.id] || 0;
              return (
                <button
                  key={w.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    playRpgSfx('henshin', muted);
                    setSave((p) => ({ ...p, equippedWeaponId: w.id }));
                  }}
                  className={`text-left rounded-2xl border-2 p-3 flex items-center justify-between gap-2 ${
                    equipped
                      ? 'bg-[#FFFDF0] border-zinc-950'
                      : 'bg-white border-zinc-200 hover:border-zinc-950'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-extrabold text-xs text-zinc-950 truncate">
                      {w.name} {plus > 0 && <span className="text-amber-600">+{plus}</span>}
                    </div>
                    <div className="text-[11px] text-zinc-600 mt-0.5 line-clamp-1">{w.subtitle}</div>
                    <div className="text-[10px] font-bold text-amber-700 mt-1 tabular-nums">
                      +{w.atkBonus + plus * 4} ATK
                    </div>
                  </div>
                  {equipped && (
                    <span className="text-[10px] font-extrabold text-zinc-950 bg-[#FFD21E] px-2.5 py-1 rounded-lg shrink-0">
                      On
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-extrabold text-zinc-950">Rider Forms (Skins)</h3>
          <div className={isMobile ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
            {RIDER_SKINS.map((sk) => {
              const unlocked = isSkinUnlocked(sk, save, courseProg);
              const equipped = save.equippedSkinId === sk.id;
              return (
                <button
                  key={sk.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    playRpgSfx('henshin', muted);
                    setSave((p) => ({ ...p, equippedSkinId: sk.id }));
                  }}
                  className={`text-left rounded-2xl border-2 p-3 flex items-center gap-3 ${
                    equipped
                      ? 'bg-[#FFFDF0] border-zinc-950'
                      : unlocked
                      ? 'bg-white border-zinc-200 hover:border-zinc-950'
                      : 'bg-zinc-50 border-zinc-200 opacity-65'
                  }`}
                >
                  <div
                    className="w-9 h-9 rounded-xl border-2 border-zinc-950 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${sk.palette.armorMain} 50%, ${sk.palette.suitDark} 50%)`,
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-xs text-zinc-950 truncate">{sk.name}</div>
                    <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                      {unlocked ? `+${sk.bonusHp} HP · +${sk.bonusAtk} ATK` : sk.unlockHint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-extrabold text-zinc-950">Aura Buff Skills (Lasts All Battle!)</h3>
          <div className={isMobile ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
            {RIDER_AURAS.map((au) => {
              const unlocked = isAuraUnlocked(au, save, courseProg);
              const equipped = save.equippedAuraId === au.id;
              return (
                <button
                  key={au.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    playRpgSfx('henshin', muted);
                    setSave((p) => ({ ...p, equippedAuraId: au.id }));
                  }}
                  className={`text-left rounded-2xl border-2 p-3 flex items-center gap-3 ${
                    equipped
                      ? 'bg-[#FFFDF0] border-zinc-950'
                      : unlocked
                      ? 'bg-white border-zinc-200 hover:border-zinc-950'
                      : 'bg-zinc-50 border-zinc-200 opacity-65'
                  }`}
                >
                  <div
                    className="w-9 h-9 rounded-xl border-2 border-zinc-950 shrink-0 flex items-center justify-center font-extrabold text-xs"
                    style={{
                      background: `radial-gradient(circle, ${au.secondaryColor} 20%, ${au.primaryColor} 85%)`,
                    }}
                  >
                    気
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-extrabold text-xs text-zinc-950 truncate">{au.name}</div>
                    <div className="text-[10px] text-zinc-600 line-clamp-1">{au.subtitle}</div>
                    <div className="text-[10px] font-bold text-amber-700 mt-0.5">
                      {equipped ? 'Equipped' : 'Tap to equip'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-zinc-200 flex items-center justify-between gap-2">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-xs font-bold text-rose-600 hover:text-rose-700 underline"
            >
              Reset RPG Progress
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-rose-700">Reset to Lv.1 basic?</span>
              <button
                type="button"
                onClick={() => {
                  setSave(DEFAULT_RPG_SAVE);
                  setConfirmReset(false);
                }}
                className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-extrabold"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1 rounded-lg bg-zinc-200 text-zinc-800 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // VICTORY / DEFEAT
  if (screen === 'victory' || screen === 'defeat') {
    const won = screen === 'victory';
    const isBossWave = wave >= activeStage.totalWaves;
    const nextWave = wave + 1;
    const nextStage = BOSS_STAGES.find((s) => s.id === activeStage.id + 1);

    return (
      <div className="space-y-4 pb-6">
        {headerBar}

        <div className="rounded-3xl bg-[#11110E] border-2 border-zinc-950 p-5 text-center text-white space-y-4">
          <div style={pixelFont} className={`text-xl font-bold ${won ? 'text-[#FFD21E]' : 'text-rose-400'}`}>
            {won ? (isBossWave ? 'BOSS CLEARED!' : `WAVE ${wave} DONE!`) : 'DEFEATED'}
          </div>
          <div className="text-xs sm:text-sm text-zinc-300">
            {won
              ? `+${xpEarned} XP${leveledUp ? ` · LEVEL UP to Lv.${save.level}!` : ''}`
              : `Knocked out on ${activeStage.name} W${wave}. Swap gear or activate your Aura and try again!`}
          </div>

          {won && unlockedBaitBanner && (
            <div className="rounded-2xl bg-[#FFD21E] border-2 border-white p-3 text-zinc-950 text-center space-y-0.5">
              <div style={pixelFont} className="text-xs font-bold">
                STAGE CLEARED!
              </div>
              <div className="text-[11px] font-extrabold">
                All blades, forms, Auras, and combo skills are ready in the Armory!
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            {won && !isBossWave ? (
              <button
                type="button"
                onClick={() => startWaveBattle(activeStage, nextWave)}
                className="min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-b-4 border-amber-700 text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{nextWave >= activeStage.totalWaves ? 'Fight BOSS!' : `Wave ${nextWave} →`}</span>
              </button>
            ) : won && nextStage ? (
              <button
                type="button"
                onClick={() => startWaveBattle(nextStage, 1)}
                className="min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-b-4 border-amber-700 text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Next Level →</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => startWaveBattle(activeStage, wave)}
                className="min-h-[46px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 border-b-4 border-amber-700 text-zinc-950 font-extrabold text-xs flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Retry Wave</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => startWaveBattle(activeStage, wave)}
              className="min-h-[46px] rounded-2xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4 text-[#FFD21E]" />
              <span>Replay Wave {wave}</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-4 text-xs">
            <button type="button" onClick={() => setScreen('armory')} className="text-[#FFD21E] font-bold hover:underline">
              Armory &amp; Auras
            </button>
            <button type="button" onClick={() => setScreen('map')} className="text-zinc-400 hover:text-white underline">
              World Map
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE BATTLE
  const riderHpPct = Math.max(0, Math.round((riderHp / riderMaxHp) * 100));
  const livingEnemies = enemiesUi.filter((e) => !e.defeated);
  const isBossWave = wave >= activeStage.totalWaves;
  const timerPct = Math.max(0, Math.min(100, (timeLeftMs / activePromptDurationMs) * 100));

  return (
    <div className="space-y-2 pb-4">
      {headerBar}

      <div className="rounded-2xl bg-[#11110E] border-2 border-zinc-950 p-2.5 space-y-2 text-white">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex-1 space-y-1 min-w-0">
            <div className="flex items-center justify-between font-bold gap-2">
              <span className="text-[#FFD21E] flex items-center gap-1.5 flex-wrap">
                <span>Rider</span>
                {auraActive && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-extrabold text-zinc-950"
                    style={{ backgroundColor: equippedAura.primaryColor }}
                  >
                    AURA ON
                  </span>
                )}
                {vulnerable && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-extrabold animate-pulse">
                    2.5× DMG
                  </span>
                )}
              </span>
              <span className="font-mono tabular-nums text-white">
                {riderHp}/{riderMaxHp}
              </span>
            </div>
            <div className="h-2.5 rounded-sm bg-zinc-800 overflow-hidden border border-zinc-700">
              <div
                className={`h-full transition-all duration-200 ${
                  riderHpPct > 35 ? 'bg-emerald-400' : 'bg-rose-500'
                }`}
                style={{ width: `${riderHpPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-zinc-300">
              <span>SP {riderSp}/{riderMaxSp}</span>
              <span className={gauge >= 100 ? 'text-[#FFD21E] font-bold' : ''}>
                BELT {gauge}%
              </span>
            </div>
          </div>

          <div className="text-right shrink-0 pl-2 border-l border-zinc-800 flex flex-col items-end gap-1">
            <div
              style={pixelFont}
              className={`text-[10px] font-bold ${isBossWave ? 'text-rose-400' : 'text-[#FFD21E]'}`}
            >
              {activeStage.tier} {isBossWave ? 'BOSS!' : `W${wave}/${activeStage.totalWaves}`}
            </div>
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceMic}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 border ${
                  micActive
                    ? 'bg-rose-600 border-[#FFD21E] text-white animate-pulse'
                    : 'bg-zinc-800 border-zinc-600 text-zinc-200 hover:border-[#FFD21E]'
                }`}
              >
                {micActive ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                <span>{micActive ? 'MIC ON' : 'Voice'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative rounded-xl overflow-hidden border-2 border-zinc-700 bg-black">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="w-full h-auto block cursor-pointer"
            style={{ imageRendering: 'pixelated' }}
          />
          {waveBanner && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
              <div
                style={pixelFont}
                className={`px-3.5 py-2 rounded-xl border-2 text-xs sm:text-sm font-bold shadow-lg ${
                  isBossWave
                    ? 'bg-rose-600 border-[#FFD21E] text-white'
                    : 'bg-zinc-950 border-[#FFD21E] text-[#FFD21E]'
                }`}
              >
                {waveBanner}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {livingEnemies.map((en) => {
              const active = en.uid === selectedUid;
              return (
                <button
                  key={en.uid}
                  type="button"
                  onClick={() => {
                    setSelectedUid(en.uid);
                    playRpgSfx('select', muted);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#FFD21E] border-white text-zinc-950'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-200'
                  }`}
                >
                  <span className="jp-font">{en.species.jpName}</span>
                  <span className="font-mono tabular-nums opacity-80">{en.hp}</span>
                </button>
              );
            })}
          </div>
          {micActive && lastSpoken && (
            <span className="text-[10px] text-[#FFD21E] font-bold truncate max-w-[110px]">
              &ldquo;{lastSpoken}&rdquo;
            </span>
          )}
        </div>

        <div className="rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-1.5 text-[11px] font-semibold text-zinc-100 min-h-[34px] flex items-center justify-between gap-2">
          <span className="leading-snug">{battleLog}</span>
          {combo >= 2 && (
            <span style={pixelFont} className="text-[10px] text-[#FFD21E] shrink-0">
              {combo}x
            </span>
          )}
        </div>
      </div>

      {/* 3-SECOND COUNTDOWN PROMPT */}
      {turn === 'prompt' && pendingAction ? (
        <div className="rounded-3xl bg-white border-2 border-zinc-950 p-3.5 space-y-2.5 shadow-[0_4px_0_#18181B]">
          {/* Countdown bar + exact seconds */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] font-extrabold">
              <span className="text-amber-800">{pendingAction.prompt.hint}</span>
              <span
                className={`font-mono tabular-nums ${
                  timeLeftMs < 1100 ? 'text-rose-600 animate-pulse' : 'text-zinc-950'
                }`}
              >
                {(timeLeftMs / 1000).toFixed(1)}s
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-zinc-200 overflow-hidden">
              <div
                className={`h-full transition-all duration-75 ${
                  timerPct > 55 ? 'bg-emerald-500' : timerPct > 30 ? 'bg-amber-500' : 'bg-rose-600'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          </div>

          <div className="jp-font text-center text-4xl font-extrabold text-zinc-950 leading-none py-1">
            {pendingAction.prompt.question}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {pendingAction.prompt.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => resolvePlayerAnswer(opt)}
                className="min-h-[46px] px-2 rounded-2xl bg-[#FFFDF2] hover:bg-[#FFD21E] border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-xs leading-tight active:translate-y-[1px]"
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="text-[10px] text-center text-rose-600 font-bold">
            Wrong or timeout = attack fails &amp; 2.5× damage taken this wave!
          </div>
        </div>
      ) : (
        <div className="rounded-3xl bg-white border-2 border-zinc-950 p-2.5 space-y-2">
          {lastAnswerNote && (
            <div
              className={`rounded-xl px-3 py-1 text-[11px] font-bold text-center ${
                lastAnswerNote.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
              }`}
            >
              {lastAnswerNote.text}
            </div>
          )}

          {commandTab === 'main' ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={turn !== 'player'}
                onClick={() => triggerActionPrompt('basic')}
                className="min-h-[50px] rounded-2xl bg-[#FFD21E] hover:bg-amber-400 disabled:opacity-50 border-2 border-zinc-950 border-b-4 text-zinc-950 font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center leading-tight active:translate-y-[1px]"
              >
                <span className="flex items-center gap-1.5">
                  <Swords className="w-4 h-4" />
                  <span>{activeWeapon.mode === 'fist' ? 'Strike' : 'Slash'}</span>
                </span>
                <span className="text-[10px] font-bold opacity-80">+12 SP</span>
              </button>

              <button
                type="button"
                disabled={turn !== 'player'}
                onClick={() => {
                  playRpgSfx('select', muted);
                  setCommandTab('skills');
                }}
                className="min-h-[50px] rounded-2xl bg-sky-50 hover:bg-sky-100 disabled:opacity-50 border-2 border-sky-700 border-b-4 text-sky-950 font-extrabold text-xs sm:text-sm flex flex-col items-center justify-center leading-tight active:translate-y-[1px]"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>Skills &amp; Combos</span>
                </span>
                <span className="text-[10px] font-bold text-sky-700">
                  5 Elements + 4 Fusions!
                </span>
              </button>

              <button
                type="button"
                disabled={turn !== 'player'}
                onClick={handleGuard}
                className="min-h-[46px] rounded-2xl bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 border-2 border-zinc-400 border-b-4 text-zinc-900 font-extrabold text-xs flex items-center justify-center gap-1.5 active:translate-y-[1px]"
              >
                <Shield className="w-4 h-4" />
                <span>Guard (+HP/SP)</span>
              </button>

              <button
                type="button"
                disabled={turn !== 'player' || gauge < 100}
                onClick={() => triggerActionPrompt('exclusive', activeUlt)}
                className={`min-h-[46px] rounded-2xl border-2 border-b-4 font-extrabold text-xs flex items-center justify-center gap-1.5 active:translate-y-[1px] ${
                  gauge >= 100
                    ? 'bg-rose-600 border-[#FFD21E] text-[#FFD21E] hover:bg-rose-500'
                    : 'bg-zinc-100 border-zinc-200 text-zinc-400'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span className="truncate">
                  {gauge >= 100 ? `EX: ${activeUlt.kanji} ${activeUlt.name}` : `Belt (${gauge}%)`}
                </span>
              </button>

              <button
                type="button"
                disabled={turn !== 'player' || auraActive}
                onClick={handleActivateAura}
                className={`col-span-2 min-h-[42px] rounded-2xl border-2 border-b-4 font-extrabold text-xs flex items-center justify-center gap-1.5 active:translate-y-[1px] transition-all ${
                  auraActive
                    ? 'bg-zinc-950 border-[#FFD21E] text-[#FFD21E]'
                    : 'bg-[#FFF7D6] hover:bg-[#FFD21E] border-zinc-950 text-zinc-950'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {auraActive
                    ? `${equippedAura.name} ACTIVE (All Battle!)`
                    : `Aura Buff · ${equippedAura.name} (Say "AURA"!)`}
                </span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {comboSkills.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600 px-0.5">
                    Combinational Fusions (ALL Foes)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {comboSkills.map((sk) => {
                      const canCast = riderSp >= sk.spCost && turn === 'player';
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          disabled={!canCast}
                          onClick={() => triggerActionPrompt('skill', sk)}
                          className={`min-h-[46px] px-2.5 rounded-2xl border-2 border-b-4 text-left flex items-center gap-2 transition-all active:translate-y-[1px] ${
                            canCast
                              ? 'bg-[#FFFBF0] border-zinc-950 hover:bg-[#FFD21E]/25'
                              : 'bg-zinc-50 border-zinc-200 opacity-55'
                          }`}
                        >
                          <span
                            className="jp-font w-9 h-8 rounded-lg text-white font-extrabold text-xs flex items-center justify-center shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${sk.color}, ${sk.secondaryColor || sk.accent})`,
                            }}
                          >
                            {sk.kanji}
                          </span>
                          <div className="min-w-0 leading-tight">
                            <div className="text-[11px] font-extrabold text-zinc-950 truncate">
                              {sk.name}
                            </div>
                            <div className="text-[10px] font-bold text-zinc-500">
                              {sk.spCost} SP · &ldquo;{sk.reading.toUpperCase()}&rdquo;
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 px-0.5">
                  Elemental Skills
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {standardSkills.map((sk) => {
                    const unlocked = isSkillUnlocked(sk, courseProg);
                    const canCast = unlocked && riderSp >= sk.spCost && turn === 'player';
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        disabled={!canCast}
                        onClick={() => triggerActionPrompt('skill', sk)}
                        className={`min-h-[46px] px-2.5 rounded-2xl border-2 border-b-4 text-left flex items-center gap-2 transition-all active:translate-y-[1px] ${
                          canCast
                            ? 'bg-white border-zinc-950 hover:bg-[#FFFDF2]'
                            : 'bg-zinc-50 border-zinc-200 opacity-60'
                        }`}
                      >
                        <span
                          className="jp-font w-8 h-8 rounded-lg text-white font-extrabold text-base flex items-center justify-center shrink-0"
                          style={{ backgroundColor: sk.color }}
                        >
                          {sk.kanji}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="text-[11px] font-extrabold text-zinc-950 truncate">
                            {sk.name}
                          </div>
                          <div className="text-[10px] font-bold text-zinc-500">
                            {sk.spCost} SP · &ldquo;{sk.reading.toUpperCase()}&rdquo;
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                    Overdrive Cut-Ins (Belt 100%)
                  </span>
                  <span className="text-[10px] font-mono font-bold text-zinc-500">
                    {gauge}%
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {ultimateSkills.map((ult) => {
                    const ready = gauge >= 100 && turn === 'player';
                    const isPicked = selectedUltId === ult.id;
                    return (
                      <button
                        key={ult.id}
                        type="button"
                        onClick={() => {
                          setSelectedUltId(ult.id);
                          playRpgSfx('select', muted);
                          if (ready) {
                            triggerActionPrompt('exclusive', ult);
                          } else {
                            setBattleLog(`Selected ${ult.kanji} ${ult.name}! Charge Belt to 100%.`);
                          }
                        }}
                        className={`min-h-[44px] px-2 rounded-xl border-2 border-b-4 text-left flex items-center gap-2 transition-all active:translate-y-[1px] ${
                          ready
                            ? 'bg-zinc-950 border-[#FFD21E] text-white hover:bg-zinc-800'
                            : isPicked
                            ? 'bg-amber-50 border-zinc-950 text-zinc-950'
                            : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                        }`}
                      >
                        <span
                          className="jp-font w-8 h-7 rounded-md text-white font-extrabold text-[11px] flex items-center justify-center shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${ult.color}, ${ult.secondaryColor || ult.accent})`,
                          }}
                        >
                          {ult.kanji}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="text-[10px] font-extrabold truncate">{ult.name}</div>
                          <div className={`text-[9px] font-bold ${ready ? 'text-[#FFD21E]' : 'text-zinc-500'}`}>
                            {ready ? 'TAP TO FIRE!' : isPicked ? 'Equipped EX' : 'Tap to equip'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCommandTab('main')}
                className="w-full min-h-[36px] rounded-xl bg-zinc-100 hover:bg-zinc-200 text-xs font-bold text-zinc-800"
              >
                Back to Actions
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
