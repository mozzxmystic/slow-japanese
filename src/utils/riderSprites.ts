import type {
  BossStage,
  MonsterSpecies,
  RiderAura,
  RiderElement,
  RiderSkin,
  RiderWeapon,
  UltimateKind,
} from '../data/riderRpgData';

// Virtual pixel resolution (scaled crisply onto canvas via imageSmoothingEnabled = false)
export const RPG_W = 240;
export const RPG_H = 136;

export interface RpgParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface DamagePopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
}

export interface ActiveFx {
  element:
    | RiderElement
    | UltimateKind
    | 'slash'
    | 'dual'
    | 'guard'
    | 'kick'
    | 'enpuu'
    | 'raiu'
    | 'shinryu'
    | 'jouki';
  kanji?: string;
  color: string;
  accent: string;
  timer: number;
  duration: number;
  targets: { x: number; y: number }[];
}

export interface ActiveEnemyVisual {
  uid: string;
  species: MonsterSpecies;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  hurt: number;
  lunge: number;
  rooted: boolean;
  defeated: boolean;
}

export interface BattleSceneState {
  stage: BossStage;
  skin: RiderSkin;
  weapon: RiderWeapon;
  enemies: ActiveEnemyVisual[];
  selectedUid: string | null;
  time: number;
  riderLunge: number;
  riderLungeX: number;
  riderHurt: number;
  riderGuard: boolean;
  riderDefeated: boolean;
  riderDeathProgress: number; // 0..1 animated collapse sequence
  activeAura: RiderAura | null;
  shake: number;
  flash: number;
  flashColor: string;
  fx: ActiveFx | null;
  particles: RpgParticle[];
  popups: DamagePopup[];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function getEnemySlotPositions(count: number): { x: number; y: number }[] {
  if (count <= 1) return [{ x: 180, y: 66 }];
  if (count === 2) return [{ x: 148, y: 74 }, { x: 200, y: 66 }];
  // Staggered classic JRPG 3-enemy formation!
  return [
    { x: 132, y: 78 },
    { x: 175, y: 64 },
    { x: 212, y: 78 },
  ];
}

export function drawStageBackground(ctx: CanvasRenderingContext2D, stage: BossStage, time: number) {
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const y = Math.floor((i * 86) / bands);
    const h = Math.ceil(86 / bands) + 1;
    const t = i / (bands - 1);
    ctx.fillStyle = i < bands / 2 ? stage.skyTop : stage.skyBottom;
    ctx.fillRect(0, y, RPG_W, h);
    if (i > 0 && i < bands - 1 && t > 0.2) {
      ctx.fillStyle = stage.skyTop;
      ctx.globalAlpha = Math.max(0.1, 0.85 - t);
      for (let x = 0; x < RPG_W; x += 4) {
        if ((x / 4 + i) % 2 === 0) ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  if (stage.theme === 'meadow') {
    px(ctx, 186, 12, 18, 18, '#FEF08A');
    px(ctx, 189, 15, 12, 12, '#FFFFFF');
    const c1 = ((time * 4) % (RPG_W + 40)) - 20;
    px(ctx, c1, 20, 26, 6, '#FFFFFF');
    px(ctx, c1 + 4, 16, 16, 4, '#FFFFFF');
    const c2 = (((time * 2.5) + 110) % (RPG_W + 40)) - 20;
    px(ctx, c2, 34, 20, 5, '#F0F9FF');
    px(ctx, 0, 70, 70, 20, '#84CC16');
    px(ctx, 10, 64, 50, 8, '#84CC16');
    px(ctx, 90, 66, 90, 24, '#65A30D');
    px(ctx, 110, 58, 50, 10, '#65A30D');
    px(ctx, 175, 72, 70, 20, '#4D7C0F');
  } else if (stage.theme === 'foundry') {
    for (let x = 0; x < RPG_W; x += 28) {
      const h = 28 + ((x * 7) % 20);
      px(ctx, x, 86 - h, 22, h, '#1E293B');
      px(ctx, x + 4, 86 - h + 6, 4, 4, '#FACC15');
      px(ctx, x + 12, 86 - h + 6, 4, 4, '#38BDF8');
    }
    for (let x = 0; x < RPG_W; x += 12) {
      const shift = Math.floor((time * 16) % 12);
      px(ctx, x + shift - 12, 86, 6, 3, '#FACC15');
    }
  } else if (stage.theme === 'shrine') {
    px(ctx, 106, 10, 28, 28, '#FDE047');
    px(ctx, 109, 13, 22, 22, '#FEF9C3');
    px(ctx, 76, 42, 88, 6, '#991B1B');
    px(ctx, 82, 48, 76, 3, '#7F1D1D');
    px(ctx, 88, 51, 7, 36, '#991B1B');
    px(ctx, 145, 51, 7, 36, '#991B1B');
    px(ctx, 115, 48, 10, 9, '#18181B');
    px(ctx, 117, 50, 6, 5, '#FFD21E');
    for (let i = 0; i < 6; i++) {
      const ex = (i * 41 + time * 8) % RPG_W;
      const ey = 80 - ((time * 14 + i * 23) % 60);
      px(ctx, ex, ey, 2, 2, i % 2 === 0 ? '#FEF08A' : '#FB923C');
    }
  } else if (stage.theme === 'torii') {
    for (let x = 10; x < RPG_W; x += 30) {
      px(ctx, x, 20, 4, 68, '#065F46');
      px(ctx, x + 1, 20, 1, 68, '#10B981');
      px(ctx, x + 12, 34, 3, 54, '#047857');
    }
    for (let i = 0; i < 5; i++) {
      const wx = ((time * 65 + i * 55) % (RPG_W + 40)) - 20;
      const wy = 24 + i * 12;
      px(ctx, RPG_W - wx, wy, 18, 1, '#A7F3D0');
    }
  } else {
    px(ctx, 96, 8, 48, 48, '#FDE047');
    px(ctx, 100, 12, 40, 40, '#FEF08A');
    px(ctx, 64, 52, 112, 36, '#09090B');
    px(ctx, 78, 36, 84, 20, '#09090B');
    px(ctx, 96, 22, 48, 18, '#09090B');
    px(ctx, 106, 16, 28, 8, '#18181B');
    px(ctx, 106, 30, 5, 6, '#FFD21E');
    px(ctx, 129, 30, 5, 6, '#FFD21E');
    px(ctx, 88, 60, 6, 8, '#A855F7');
    px(ctx, 146, 60, 6, 8, '#A855F7');
    if (Math.sin(time * 9) > 0.94) {
      px(ctx, 32, 0, 2, 38, '#FFFFFF');
      px(ctx, 30, 38, 6, 2, '#FDE047');
      px(ctx, 34, 40, 2, 26, '#FFFFFF');
    }
  }

  px(ctx, 0, 86, RPG_W, 4, stage.groundTop);
  px(ctx, 0, 90, RPG_W, RPG_H - 90, stage.groundBottom);
  for (let gx = 0; gx < RPG_W; gx += 16) {
    px(ctx, gx, 90, 8, 5, stage.groundTop);
    px(ctx, gx + 8, 95, 8, 4, '#00000022');
  }
  px(ctx, 0, 126, RPG_W, 10, '#00000033');
}

// Dramatic anime-style Aura renderers inspired by user references
export function drawRiderAura(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  aura: RiderAura,
  time: number,
  layer: 'back' | 'front' = 'back'
) {
  ctx.save();
  const cx = Math.round(x);
  const footY = Math.round(y + 34);

  if (aura.id === 'aura-yellow') {
    // Super Golden Flash Flame + Cyan Lightning (back flame spires + front sparks!)
    if (layer === 'back') {
      const sway = Math.sin(time * 24) * 2.5;
      // Outer blazing flame aura spikes
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(cx - 24, footY);
      ctx.lineTo(cx - 28 + sway, footY - 26);
      ctx.lineTo(cx - 18, footY - 22);
      ctx.lineTo(cx - 22 - sway, footY - 46);
      ctx.lineTo(cx - 11, footY - 38);
      ctx.lineTo(cx + sway * 0.6, footY - 64 - Math.sin(time * 32) * 5);
      ctx.lineTo(cx + 12, footY - 38);
      ctx.lineTo(cx + 24 + sway, footY - 48);
      ctx.lineTo(cx + 18, footY - 24);
      ctx.lineTo(cx + 28 - sway, footY - 28);
      ctx.lineTo(cx + 24, footY);
      ctx.closePath();
      ctx.fill();

      // Inner incandescent yellow-white flame core
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(cx - 16, footY);
      ctx.lineTo(cx - 19 - sway * 0.5, footY - 24);
      ctx.lineTo(cx - 10, footY - 34);
      ctx.lineTo(cx, footY - 52 - Math.cos(time * 28) * 4);
      ctx.lineTo(cx + 11, footY - 34);
      ctx.lineTo(cx + 19 + sway * 0.5, footY - 22);
      ctx.lineTo(cx + 16, footY);
      ctx.closePath();
      ctx.fill();

      // Rising vertical speed streaks
      for (let i = 0; i < 6; i++) {
        const sx = cx - 18 + i * 7;
        const sy = footY - ((time * 88 + i * 17) % 52);
        px(ctx, sx, sy, 2, 10, i % 2 === 0 ? '#FFFFFF' : '#FEF08A');
      }
    } else {
      // Crackling Cyan-White Lightning Bolts jumping in front!
      if (Math.sin(time * 29) > -0.25) {
        const bx = cx + Math.sin(time * 43) * 14;
        const by = y - 14 + ((Math.floor(time * 18) * 13) % 24);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(bx - 6, by - 10);
        ctx.lineTo(bx + 4, by - 2);
        ctx.lineTo(bx - 4, by + 5);
        ctx.lineTo(bx + 7, by + 15);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  } else if (aura.id === 'aura-green') {
    // Swirling Emerald/Mint Crescent Wind Ribbons
    for (let i = 0; i < 3; i++) {
      const showFront = i % 2 === 0;
      if ((layer === 'front') !== showFront) continue;
      const phase = time * (4.8 + i * 0.7) + i * 2.1;
      const ry = footY - 12 - i * 14;
      const rx = 20 + i * 4;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = i === 1 ? '#10B981' : '#A7F3D0';
      ctx.lineWidth = 3 - i * 0.4;
      ctx.beginPath();
      const startA = phase;
      ctx.ellipse(cx, ry, rx, 7, -0.14, startA, startA + Math.PI * 1.1);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, ry, rx, 7, -0.14, startA + 0.15, startA + Math.PI * 0.8);
      ctx.stroke();
    }
    if (layer === 'back') {
      ctx.globalAlpha = 0.25;
      px(ctx, cx - 18, y - 16, 36, 52, '#10B981');
    }
  } else if (aura.id === 'aura-purple') {
    // Swirling Violet/Magenta Void Plasma Flame Bands
    for (let i = 0; i < 4; i++) {
      const isFront = i === 1 || i === 3;
      if ((layer === 'front') !== isFront) continue;
      const phase = time * (5.2 + i * 0.4) + i * 1.6;
      const ry = footY - 8 - i * 12;
      const rx = 18 + Math.sin(phase) * 4 + (i % 2) * 5;
      ctx.globalAlpha = 0.82;
      ctx.strokeStyle = i % 2 === 0 ? '#9333EA' : '#E879F9';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(cx, ry, rx, 6.5, 0.1 * (i % 2 === 0 ? 1 : -1), phase, phase + Math.PI * 1.25);
      ctx.stroke();
      ctx.strokeStyle = '#FAF5FF';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, ry, rx - 1, 5, 0.1 * (i % 2 === 0 ? 1 : -1), phase + 0.2, phase + Math.PI * 0.9);
      ctx.stroke();
    }
    if (layer === 'back') {
      ctx.globalAlpha = 0.28 + Math.sin(time * 9) * 0.08;
      px(ctx, cx - 16, y - 18, 32, 54, '#A855F7');
    }
  } else if (aura.id === 'aura-red') {
    // Crimson Tempest Vortex + Purple-White Electric Lightning Arcs
    if (layer === 'back') {
      ctx.globalAlpha = 0.34;
      px(ctx, cx - 22, y - 20, 44, 56, '#991B1B');
      for (let i = 0; i < 3; i++) {
        const ang = time * 6.5 + i * 2.1;
        ctx.globalAlpha = 0.88;
        ctx.strokeStyle = i === 0 ? '#EF4444' : '#FB7185';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, y + 10, 22 + i * 3, ang, ang + Math.PI * 0.85);
        ctx.stroke();
      }
    } else {
      for (let b = 0; b < 2; b++) {
        if (Math.sin(time * 24 + b * 2.4) > -0.2) {
          const sx = cx + (b === 0 ? -18 : 16) + Math.sin(time * 35 + b) * 4;
          const sy = y - 12 + b * 10;
          ctx.strokeStyle = '#C4B5FD';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + (b === 0 ? 10 : -10), sy + 9);
          ctx.lineTo(sx + (b === 0 ? -3 : 4), sy + 18);
          ctx.lineTo(sx + (b === 0 ? 12 : -12), sy + 28);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
  } else {
    // Generic Goku-style Super Saiyan / Ultra Instinct multi-layer flame spires (blue, silver, rose, orange, cyan, void)
    const sway = Math.sin(time * 26) * 2.8;
    const isSilver = aura.id === 'aura-silver';
    const isVoid = aura.id === 'aura-void';
    if (layer === 'back') {
      // Base energy ground glow ring
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = isVoid ? aura.secondaryColor : aura.primaryColor;
      ctx.beginPath();
      ctx.ellipse(cx, footY + 1, 28 + Math.sin(time * 18) * 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outer roaring jagged ki flame crown
      ctx.globalAlpha = isVoid ? 0.88 : 0.76;
      ctx.fillStyle = aura.primaryColor;
      ctx.beginPath();
      ctx.moveTo(cx - 26, footY);
      ctx.lineTo(cx - 32 + sway, footY - 22);
      ctx.lineTo(cx - 21, footY - 20);
      ctx.lineTo(cx - 26 - sway, footY - 46 - Math.sin(time * 22) * 3);
      ctx.lineTo(cx - 12, footY - 38);
      ctx.lineTo(cx - 6 + sway * 0.5, footY - 62 - Math.cos(time * 29) * 4);
      ctx.lineTo(cx + sway * 0.4, footY - 70 - Math.sin(time * 34) * 5);
      ctx.lineTo(cx + 8 - sway * 0.4, footY - 58);
      ctx.lineTo(cx + 13, footY - 39);
      ctx.lineTo(cx + 27 + sway, footY - 48 - Math.cos(time * 24) * 3);
      ctx.lineTo(cx + 21, footY - 21);
      ctx.lineTo(cx + 32 - sway, footY - 24);
      ctx.lineTo(cx + 26, footY);
      ctx.closePath();
      ctx.fill();

      if (isVoid) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Inner blazing core
      ctx.globalAlpha = isSilver ? 0.92 : 0.84;
      ctx.fillStyle = aura.secondaryColor;
      ctx.beginPath();
      ctx.moveTo(cx - 17, footY);
      ctx.lineTo(cx - 21 - sway * 0.5, footY - 24);
      ctx.lineTo(cx - 11, footY - 36);
      ctx.lineTo(cx, footY - 55 - Math.cos(time * 30) * 4);
      ctx.lineTo(cx + 11, footY - 35);
      ctx.lineTo(cx + 20 + sway * 0.5, footY - 23);
      ctx.lineTo(cx + 17, footY);
      ctx.closePath();
      ctx.fill();

      // Rising vertical ki energy streaks
      for (let i = 0; i < 8; i++) {
        const sx = cx - 22 + i * 6.5 + Math.sin(time * 12 + i) * 2;
        const sy = footY - ((time * (90 + (i % 3) * 18) + i * 19) % 58);
        px(ctx, sx, sy, isSilver ? 1.5 : 2, isSilver ? 12 : 9, i % 2 === 0 ? '#FFFFFF' : aura.secondaryColor);
      }
    } else {
      // Shimmering floating particles / Ultra Instinct specks
      for (let p = 0; p < (isSilver ? 7 : 4); p++) {
        const ang = time * 4 + p * 1.4;
        const pxX = cx + Math.sin(ang) * (18 + (p % 2) * 7);
        const pxY = footY - ((time * 42 + p * 13) % 58);
        ctx.globalAlpha = 0.9;
        px(ctx, pxX, pxY, 2, 2, p % 2 === 0 ? '#FFFFFF' : aura.lightningColor);
      }
      // Crackling energy bolts around the Hero
      if (Math.sin(time * 28) > -0.35) {
        const side = Math.sin(time * 19) > 0 ? 1 : -1;
        const bx = cx + side * (12 + Math.sin(time * 41) * 6);
        const by = y - 16 + ((Math.floor(time * 20) * 11) % 26);
        ctx.strokeStyle = aura.lightningColor;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(bx - 5 * side, by - 9);
        ctx.lineTo(bx + 5 * side, by - 1);
        ctx.lineTo(bx - 3 * side, by + 6);
        ctx.lineTo(bx + 7 * side, by + 16);
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

export function drawRiderSprite(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  skin: RiderSkin,
  weapon: RiderWeapon,
  time: number,
  options: {
    hurt?: boolean;
    guard?: boolean;
    lunge?: number;
    lungeTargetX?: number;
    defeated?: boolean;
    deathProgress?: number;
    aura?: RiderAura | null;
  } = {}
) {
  const dp = Math.max(0, Math.min(1, options.deathProgress ?? (options.defeated ? 1 : 0)));
  const isDead = options.defeated || dp > 0;
  const bob = isDead ? 0 : Math.sin(time * 5.2) > 0 ? 0 : 1;
  const dist = (options.lungeTargetX ?? 126) - baseX;
  const x = Math.round(baseX + (options.lunge || 0) * Math.min(72, dist * 0.55) - dp * 12);
  const y = Math.round(baseY + bob + (dp > 0.28 ? (dp - 0.28) * 18 : 0));
  const p = skin.palette;

  // Ground shadow widens as hero collapses
  px(ctx, x - 14 - dp * 8, baseY + 34, 30 + dp * 16, 5, 'rgba(0,0,0,0.38)');

  // Back layer of active Aura skill (stays ON until end of wave!)
  if (options.aura && !isDead) {
    drawRiderAura(ctx, x, y, options.aura, time, 'back');
  } else if (p.aura && !isDead) {
    ctx.globalAlpha = 0.24 + Math.sin(time * 8) * 0.1;
    px(ctx, x - 14, y - 14, 30, 50, p.aura);
    ctx.globalAlpha = 1;
  }

  // Rotate hero backward onto the ground during death sequence!
  ctx.save();
  if (dp > 0) {
    const pivotX = x - 6;
    const pivotY = baseY + 34;
    const fallAngle =
      dp < 0.28
        ? -dp * 0.65 // initial hit stagger
        : dp < 0.65
        ? -0.18 - ((dp - 0.28) / 0.37) * 0.65 // falling backward
        : -0.83 - ((dp - 0.65) / 0.35) * 0.74; // collapse flat on back
    ctx.translate(pivotX, pivotY);
    ctx.rotate(fallAngle);
    ctx.translate(-pivotX, -pivotY);
  }

  // Flowing Kamen Rider scarf
  const w1 = Math.round(Math.sin(time * 10) * 2);
  const w2 = Math.round(Math.cos(time * 10) * 2.5);
  px(ctx, x - 14, y - 2 + w1 * 0.4, 11, 5, p.scarf);
  px(ctx, x - 24, y - 1 + w1, 12, 4, p.scarf);
  px(ctx, x - 31, y + 1 + w2, 8, 3, p.scarfShade);
  px(ctx, x - 35, y + w2, 4, 2, p.scarf);

  const flashWhite = options.hurt && Math.floor(time * 24) % 2 === 0;
  const main = flashWhite ? '#FFFFFF' : p.armorMain;
  const shade = flashWhite ? '#FFFFFF' : p.armorShade;
  const dark = flashWhite ? '#FFFFFF' : p.suitDark;
  const trim = flashWhite ? '#FFFFFF' : p.whiteTrim;

  // Legs & white boots
  px(ctx, x - 9, y + 18, 7, 10, dark);
  px(ctx, x - 7, y + 18, 2, 10, p.suitStripe);
  px(ctx, x - 9, y + 20, 6, 4, main);
  px(ctx, x - 8, y + 24, 5, 3, main);
  px(ctx, x - 10, y + 27, 8, 8, trim);
  px(ctx, x - 10, y + 33, 10, 3, trim);

  px(ctx, x + 2, y + 18, 7, 10, dark);
  px(ctx, x + 4, y + 18, 2, 10, p.suitStripe);
  px(ctx, x + 3, y + 20, 6, 4, main);
  px(ctx, x + 4, y + 24, 5, 3, main);
  px(ctx, x + 2, y + 27, 8, 8, trim);
  px(ctx, x + 2, y + 33, 11, 3, trim);

  // Torso & honeycomb armor
  px(ctx, x - 10, y + 3, 20, 16, dark);
  px(ctx, x - 9, y + 4, 18, 8, trim);
  px(ctx, x - 14, y + 1, 8, 6, main);
  px(ctx, x - 15, y, 4, 3, p.armorHighlight);
  px(ctx, x + 6, y + 1, 8, 6, main);
  px(ctx, x + 11, y, 4, 3, p.armorHighlight);
  px(ctx, x - 7, y + 3, 14, 5, main);
  px(ctx, x - 4, y + 8, 8, 6, main);
  px(ctx, x - 2, y + 9, 4, 3, p.armorHighlight);
  px(ctx, x - 6, y + 5, 3, 2, trim);
  px(ctx, x + 3, y + 5, 3, 2, trim);

  // N-Bolt Henshin belt
  px(ctx, x - 10, y + 15, 20, 4, p.beltBand);
  px(ctx, x - 4, y + 14, 8, 6, main);
  px(ctx, x - 3, y + 15, 6, 4, p.armorHighlight);
  px(ctx, x - 1, y + 16, 2, 2, '#18181B');

  // Arms
  px(ctx, x - 13, y + 6, 5, 9, dark);
  px(ctx, x - 14, y + 13, 6, 5, trim);
  px(ctx, x - 14, y + 12, 6, 2, main);

  px(ctx, x + 8, y + 6, 6, 9, dark);
  px(ctx, x + 9, y + 12, 6, 2, main);
  px(ctx, x + 9, y + 13, 6, 5, trim);

  // Left blade (Dual / Unanimated Bait Dual / Overdrive)
  if (weapon.mode === 'bait_dual') {
    // Sleek static dual blade (NO animation, NO glowing sparks — bait for full weapons!)
    px(ctx, x - 16, y + 11, 5, 2, '#475569');
    for (let i = 0; i < 16; i++) {
      px(ctx, x - 15 - Math.floor(i * 0.5), y + 11 - i, 3, 2, '#94A3B8');
      px(ctx, x - 16 - Math.floor(i * 0.5), y + 11 - i, 1, 2, '#F1F5F9');
    }
  } else if (weapon.mode === 'dual' || weapon.mode === 'thunder') {
    const rCol = weapon.bladeRightColor;
    for (let i = 0; i < 18; i++) {
      px(ctx, x - 14 - Math.floor(i * 0.6), y + 12 - i, 3, 2, rCol);
      if (i % 4 === 0) px(ctx, x - 15 - Math.floor(i * 0.6), y + 12 - i, 1, 2, '#FFFFFF');
    }
    px(ctx, x - 16, y + 11, 5, 2, shade);
  }

  // Right blade (Hiragana / Katakana / Bait Dual / Dual / Overdrive)
  if (weapon.mode === 'bait_dual') {
    // Static right cool blade (no flicker/sparks)
    px(ctx, x + 12, y + 12, 4, 3, '#18181B');
    px(ctx, x + 15, y + 10, 3, 6, '#64748B');
    for (let i = 0; i < 20; i++) {
      px(ctx, x + 17 + i, y + 10 - Math.floor(i * 0.52), 3, 3, '#CBD5E1');
      px(ctx, x + 17 + i, y + 10 - Math.floor(i * 0.52), 2, 1, '#FFFFFF');
    }
  } else if (
    weapon.mode === 'hiragana' ||
    weapon.mode === 'katakana' ||
    weapon.mode === 'dual' ||
    weapon.mode === 'thunder'
  ) {
    const lCol = weapon.bladeLeftColor;
    px(ctx, x + 12, y + 12, 4, 3, '#18181B');
    px(ctx, x + 15, y + 10, 3, 6, shade);
    for (let i = 0; i < 22; i++) {
      const curve =
        weapon.mode === 'katakana'
          ? 0
          : Math.floor(Math.sin((i / 22) * Math.PI) * -3);
      px(ctx, x + 17 + i, y + 10 - Math.floor(i * 0.55) + curve, 3, 3, lCol);
      px(ctx, x + 17 + i, y + 10 - Math.floor(i * 0.55) + curve, 2, 1, '#FFFFFF');
    }
    if (weapon.mode === 'thunder' && Math.floor(time * 16) % 2 === 0) {
      px(ctx, x + 22, y - 2, 2, 5, '#FEF08A');
      px(ctx, x + 31, y - 5, 2, 4, '#FB7185');
    }
  } else if (!isDead && Math.floor(time * 10) % 2 === 0) {
    px(ctx, x + 14, y + 11, 2, 2, '#FEF08A');
    px(ctx, x + 16, y + 14, 2, 2, '#FFD21E');
  }

  // Helmet, lightning antennae & compound red eyes (dims when defeated!)
  const visorDim = isDead && dp > 0.35;
  px(ctx, x - 9, y - 20, 2, 8, main);
  px(ctx, x - 7, y - 14, 3, 4, main);
  px(ctx, x + 7, y - 20, 2, 8, main);
  px(ctx, x + 4, y - 14, 3, 4, main);
  px(ctx, x - 8, y - 12, 16, 15, dark);
  px(ctx, x - 6, y - 14, 12, 3, main);
  px(ctx, x - 2, y - 12, 4, 8, main);
  px(ctx, x - 8, y - 10, 2, 6, shade);
  px(ctx, x + 6, y - 10, 2, 6, shade);
  px(ctx, x - 6, y - 7, 5, 4, visorDim ? '#3F3F46' : flashWhite ? '#FFFFFF' : p.visor);
  px(ctx, x + 1, y - 7, 5, 4, visorDim ? '#3F3F46' : flashWhite ? '#FFFFFF' : p.visor);
  if (!visorDim) {
    px(ctx, x + 2, y - 6, 2, 1, p.visorGlow);
    px(ctx, x - 5, y - 6, 2, 1, p.visorGlow);
  } else {
    // Cracked dark visor lines!
    px(ctx, x - 4, y - 7, 1, 3, '#18181B');
    px(ctx, x + 3, y - 6, 1, 3, '#18181B');
  }

  ctx.restore();

  // Rising static smoke & warning sparks during death collapse!
  if (isDead && dp > 0.1) {
    for (let s = 0; s < 3; s++) {
      const puffT = (time * 1.4 + s * 0.45) % 1;
      ctx.globalAlpha = (1 - puffT) * 0.65;
      px(
        ctx,
        x - 16 + s * 9 + Math.sin(time * 4 + s) * 2,
        baseY + 28 - puffT * 24,
        4 + puffT * 3,
        4,
        s % 2 === 0 ? '#71717A' : '#EF4444'
      );
    }
    ctx.globalAlpha = 1;
  }

  // Front layer of active Aura skill (crackling bolts / swirling ribbons in front!)
  if (options.aura && !isDead) {
    drawRiderAura(ctx, x, y, options.aura, time, 'front');
  }

  if (options.guard && !isDead) {
    ctx.globalAlpha = 0.55;
    px(ctx, x + 18, y - 14, 4, 48, '#38BDF8');
    px(ctx, x + 20, y - 10, 2, 40, '#E0F2FE');
    ctx.globalAlpha = 1;
  }
}

export function drawMonsterSprite(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  species: MonsterSpecies,
  time: number,
  options: {
    scale?: number;
    hurt?: boolean;
    lunge?: number;
    rooted?: boolean;
    silhouette?: boolean;
  } = {}
) {
  const sc = options.scale ?? (species.isBoss ? 1.25 : 0.86);
  const bob = Math.sin(time * 4.6 + centerX * 0.1) * 2;
  const flash = options.hurt && Math.floor(time * 24) % 2 === 0;
  const x = Math.round(centerX - (options.lunge || 0) * 32);
  const y = Math.round(centerY + bob);

  const c = (hex: string) => {
    if (options.silhouette) return '#18181B';
    if (flash) return '#FFFFFF';
    return hex;
  };

  // Shadow
  px(ctx, x - 14 * sc, centerY + 18 * sc, 28 * sc, 4 * sc, 'rgba(0,0,0,0.34)');

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, sc);

  const pri = species.primaryColor;
  const sec = species.secondaryColor;
  const acc = species.accentColor;

  if (species.kind === 'jelly') {
    const squish = Math.sin(time * 6) > 0 ? 1 : 0;
    px(ctx, -13, -4 + squish, 26, 20 - squish, c(pri));
    px(ctx, -10, -10 + squish, 20, 8, c(pri));
    px(ctx, -6, -13 + squish, 12, 4, c(acc));
    // Wobbly jelly bottom drops
    px(ctx, -12, 14, 6, 4, c(sec));
    px(ctx, -2, 15, 6, 4, c(sec));
    px(ctx, 7, 14, 5, 4, c(sec));
    // Gloss & eyes
    px(ctx, -9, -6, 5, 3, c('#FFFFFF'));
    if (!options.silhouette) {
      px(ctx, -7, 1, 4, 5, '#18181B');
      px(ctx, 3, 1, 4, 5, '#18181B');
      px(ctx, -6, 2, 1, 2, '#FFFFFF');
      px(ctx, 4, 2, 1, 2, '#FFFFFF');
      px(ctx, -3, 8, 6, 2, sec);
    }
    if (species.isBoss && !options.silhouette) {
      // Golden slime king crown!
      px(ctx, -8, -19, 16, 6, '#FFD21E');
      px(ctx, -8, -22, 4, 3, '#FFD21E');
      px(ctx, -2, -23, 4, 4, '#FFD21E');
      px(ctx, 4, -22, 4, 3, '#FFD21E');
    }
  } else if (species.kind === 'goblin') {
    // Pointy ears & fierce face
    px(ctx, -15, -10, 6, 5, c(pri));
    px(ctx, 9, -10, 6, 5, c(pri));
    px(ctx, -9, -14, 18, 15, c(pri));
    px(ctx, -10, 1, 20, 14, c(sec)); // tunic
    px(ctx, -10, 11, 20, 3, c(acc)); // belt
    px(ctx, -8, 15, 6, 6, c('#18181B')); // boots
    px(ctx, 2, 15, 6, 6, c('#18181B'));
    // Wooden/iron club facing Rider
    px(ctx, -17, -4, 5, 16, c('#78350F'));
    px(ctx, -19, -6, 7, 5, c('#92400E'));
    if (!options.silhouette) {
      px(ctx, -6, -9, 4, 3, '#FEF08A');
      px(ctx, 2, -9, 4, 3, '#FEF08A');
      px(ctx, -4, -3, 8, 2, '#FFFFFF');
    }
  } else if (species.kind === 'dino') {
    // Adorable chunky pixel T-Rex / Raptor facing left toward Rider!
    // Tail
    px(ctx, 9, 4, 9, 6, c(pri));
    px(ctx, 16, 2, 5, 5, c(sec));
    // Dorsal spikes
    px(ctx, 1, -18, 4, 4, c(acc));
    px(ctx, 7, -10, 4, 4, c(acc));
    px(ctx, 11, 0, 3, 4, c(acc));
    // Body & head
    px(ctx, -10, -4, 22, 18, c(pri));
    px(ctx, -8, 4, 10, 10, c(acc)); // belly
    px(ctx, -16, -18, 20, 14, c(pri)); // snout head
    px(ctx, -18, -10, 14, 5, c(sec)); // jaw
    if (!options.silhouette) {
      px(ctx, -14, -10, 2, 3, '#FFFFFF'); // sharp tooth
      px(ctx, -10, -10, 2, 3, '#FFFFFF');
      px(ctx, -9, -15, 4, 4, '#18181B'); // eye
      px(ctx, -8, -14, 2, 2, '#FFFFFF');
    }
    // Tiny cute arms & big feet
    px(ctx, -13, 2, 5, 3, c(sec));
    px(ctx, -7, 14, 6, 7, c(sec));
    px(ctx, 4, 14, 6, 7, c(sec));
  } else if (species.kind === 'tentacle') {
    const wave = Math.sin(time * 9) * 3;
    // Bulbous kraken head
    px(ctx, -11, -16, 22, 18, c(pri));
    px(ctx, -7, -20, 14, 5, c(acc));
    // 4 squiggly animated tentacles!
    px(ctx, -14 + wave * 0.4, 2, 5, 16, c(sec));
    px(ctx, -6 - wave * 0.4, 2, 5, 18, c(pri));
    px(ctx, 2 + wave * 0.4, 2, 5, 18, c(sec));
    px(ctx, 10 - wave * 0.4, 2, 5, 16, c(pri));
    // Suction dot accents
    if (!options.silhouette) {
      px(ctx, -7, -9, 5, 4, '#FEF08A');
      px(ctx, 2, -9, 5, 4, '#FEF08A');
      px(ctx, -5, -8, 2, 2, '#18181B');
      px(ctx, 4, -8, 2, 2, '#18181B');
      px(ctx, -13 + wave * 0.4, 10, 2, 2, acc);
      px(ctx, 3 + wave * 0.4, 12, 2, 2, acc);
    }
  } else if (species.kind === 'shroom') {
    // Bouncy spotted puff-shroom
    px(ctx, -14, -12, 28, 13, c(pri));
    px(ctx, -10, -17, 20, 6, c(pri));
    px(ctx, -8, -11, 5, 4, c(acc)); // spots
    px(ctx, 4, -12, 5, 4, c(acc));
    px(ctx, -2, -16, 4, 3, c(acc));
    px(ctx, -8, 1, 16, 15, c('#FEF3C7')); // stalk
    if (!options.silhouette) {
      px(ctx, -5, 5, 3, 4, '#18181B');
      px(ctx, 2, 5, 3, 4, '#18181B');
    }
  } else if (species.kind === 'drone') {
    // Hovering Katakana spark drone
    const hover = Math.sin(time * 9) * 3;
    ctx.translate(0, hover - 6);
    px(ctx, -14, -2, 6, 4, c(sec)); // side wings
    px(ctx, 8, -2, 6, 4, c(sec));
    px(ctx, -9, -10, 18, 18, c(pri));
    px(ctx, -6, -6, 12, 10, c('#0F172A'));
    if (!options.silhouette) {
      px(ctx, -4, -3, 8, 4, acc); // glowing eye beam
    }
    px(ctx, -2, -15, 4, 5, c(acc)); // antenna
  } else if (species.kind === 'crab') {
    // Snapping gear crab
    px(ctx, -18, -6, 8, 9, c(pri)); // left claw
    px(ctx, 10, -6, 8, 9, c(pri)); // right claw
    px(ctx, -12, -4, 24, 15, c(pri));
    px(ctx, -9, -8, 18, 5, c(sec));
    px(ctx, -14, 11, 5, 5, c(sec));
    px(ctx, -6, 11, 4, 5, c(sec));
    px(ctx, 2, 11, 4, 5, c(sec));
    px(ctx, 9, 11, 5, 5, c(sec));
    if (!options.silhouette) {
      px(ctx, -6, 0, 4, 4, '#FFFFFF');
      px(ctx, 2, 0, 4, 4, '#FFFFFF');
      px(ctx, -5, 1, 2, 2, '#18181B');
      px(ctx, 3, 1, 2, 2, '#18181B');
    }
  } else if (species.kind === 'crow') {
    const flap = Math.sin(time * 13) * 4;
    px(ctx, -20, -4 + flap, 12, 9, c(sec));
    px(ctx, 8, -4 - flap, 12, 9, c(sec));
    px(ctx, -9, -12, 18, 22, c(pri));
    px(ctx, -16, -6, 8, 4, c('#FACC15')); // beak
    if (!options.silhouette) {
      px(ctx, -6, -9, 4, 3, acc);
      px(ctx, 2, -9, 4, 3, acc);
    }
  } else if (species.kind === 'bot') {
    px(ctx, -2, -22, 4, 7, c('#94A3B8'));
    px(ctx, -4, -26, 8, 5, c('#EF4444'));
    px(ctx, -13, -15, 26, 18, c(pri));
    px(ctx, -10, -11, 20, 8, c('#0F172A'));
    if (!options.silhouette) px(ctx, -7, -9, 14, 4, acc);
    px(ctx, -15, 3, 30, 17, c(sec));
    px(ctx, -8, 6, 16, 10, c('#FFD21E'));
    px(ctx, -11, 20, 8, 6, c('#0F172A'));
    px(ctx, 3, 20, 8, 6, c('#0F172A'));
  } else if (species.kind === 'oni') {
    px(ctx, -12, -24, 5, 10, c('#FACC15'));
    px(ctx, 7, -24, 5, 10, c('#FACC15'));
    px(ctx, -15, -16, 30, 9, c('#1C1917'));
    px(ctx, -13, -8, 26, 18, c(pri));
    if (!options.silhouette) {
      px(ctx, -9, -3, 5, 4, '#FEF08A');
      px(ctx, 4, -3, 5, 4, '#FEF08A');
      px(ctx, -7, 4, 14, 3, '#FFFFFF');
    }
    px(ctx, -15, 10, 30, 15, c(sec));
    px(ctx, -12, 16, 24, 9, c('#FACC15'));
    px(ctx, -22, -8, 5, 26, c('#44403C'));
  } else if (species.kind === 'tengu') {
    const flap = Math.round(Math.sin(time * 12) * 3);
    px(ctx, -29, -8 + flap, 15, 14, c(sec));
    px(ctx, 14, -8 - flap, 15, 14, c(sec));
    px(ctx, -11, -15, 22, 18, c('#DC2626'));
    px(ctx, -18, -6, 9, 4, c('#EF4444'));
    px(ctx, -5, -20, 10, 5, c('#18181B'));
    if (!options.silhouette) {
      px(ctx, -7, -10, 4, 3, '#FEF08A');
      px(ctx, 3, -10, 4, 3, '#FEF08A');
    }
    px(ctx, -12, 3, 24, 20, c(pri));
    px(ctx, -7, 8, 14, 10, c('#FFFFFF'));
  } else if (species.kind === 'ghost') {
    // Floating spirit wisp / bourei
    const floatY = Math.sin(time * 6) * 4;
    ctx.translate(0, floatY - 4);
    px(ctx, -10, -14, 20, 18, c(pri));
    px(ctx, -7, -18, 14, 5, c(pri));
    // Flowing jagged tail wisps
    px(ctx, -11, 4, 5, 10, c(sec));
    px(ctx, -4, 4, 6, 13, c(pri));
    px(ctx, 4, 4, 6, 10, c(sec));
    if (!options.silhouette) {
      px(ctx, -6, -7, 4, 5, '#0F172A');
      px(ctx, 2, -7, 4, 5, '#0F172A');
      px(ctx, -5, -6, 2, 2, acc);
      px(ctx, 3, -6, 2, 2, acc);
      px(ctx, -3, 0, 6, 2, acc); // tiny eerie grin
    }
  } else if (species.kind === 'golem') {
    // Heavy runed stone guardian
    px(ctx, -16, -12, 32, 22, c(pri));
    px(ctx, -11, -18, 22, 8, c(sec)); // carved head block
    px(ctx, -21, -8, 6, 18, c(sec)); // massive arms
    px(ctx, 15, -8, 6, 18, c(sec));
    px(ctx, -12, 10, 9, 10, c(sec)); // thick legs
    px(ctx, 3, 10, 9, 10, c(sec));
    if (!options.silhouette) {
      px(ctx, -7, -15, 5, 3, acc); // glowing rune eyes
      px(ctx, 2, -15, 5, 3, acc);
      px(ctx, -4, -4, 8, 8, '#18181B');
      px(ctx, -2, -2, 4, 4, acc); // chest core
    }
  } else if (species.kind === 'dragon') {
    // Winged elemental wyvern/dragon!
    const wing = Math.round(Math.sin(time * 10) * 4);
    px(ctx, -26, -16 + wing, 16, 12, c(sec)); // left wing
    px(ctx, 10, -16 - wing, 16, 12, c(sec)); // right wing
    px(ctx, -10, -12, 20, 22, c(pri)); // torso
    px(ctx, -12, -20, 18, 10, c(pri)); // snout head
    px(ctx, -18, -17, 7, 5, c(pri)); // jaw
    px(ctx, -8, -24, 4, 5, c(acc)); // horns
    px(ctx, 2, -24, 4, 5, c(acc));
    px(ctx, -7, 10, 5, 9, c(sec));
    px(ctx, 3, 10, 5, 9, c(sec));
    if (!options.silhouette) {
      px(ctx, -8, -17, 4, 3, '#FEF08A');
      px(ctx, -7, -16, 2, 2, '#DC2626');
      px(ctx, -4, -4, 8, 11, acc); // belly plates
    }
  } else if (species.kind === 'humanoid_slime') {
    // Slimy Humanoid Ooze Knight with dripping pauldrons & gelatinous blade!
    const drip = Math.round(Math.sin(time * 8) * 2);
    px(ctx, -10, -18, 20, 14, c(pri)); // jelly helm
    px(ctx, -14, -4, 28, 18, c(pri)); // broad ooze torso
    px(ctx, -16, -2 + drip, 6, 10, c(sec)); // dripping shoulders
    px(ctx, 10, -2 - drip, 6, 12, c(sec));
    px(ctx, -9, 14, 6, 10, c(sec)); // legs
    px(ctx, 3, 14, 6, 10, c(sec));
    // Ooze spear/sword facing left
    px(ctx, -20, -14, 4, 26, c(acc));
    px(ctx, -22, -16, 8, 5, c(pri));
    if (!options.silhouette) {
      px(ctx, -6, -12, 4, 4, '#FFFFFF');
      px(ctx, 2, -12, 4, 4, '#FFFFFF');
      px(ctx, -5, -11, 2, 2, '#18181B');
      px(ctx, 3, -11, 2, 2, '#18181B');
      px(ctx, -3, 2, 6, 6, acc); // bubble core
    }
  } else if (species.kind === 'humanoid_ghost') {
    // Ghost Humanoid — tall hooded spectral reaper with floating tattered cloak & lantern!
    const sway = Math.round(Math.sin(time * 5.5) * 3);
    ctx.translate(0, sway - 4);
    px(ctx, -11, -24, 22, 16, c('#1E1B4B')); // deep hood
    px(ctx, -8, -28, 16, 6, c('#312E81')); // pointed cowl
    px(ctx, -13, -8, 26, 24, c(sec)); // tattered robe
    px(ctx, -15, 16, 6, 8, c(pri)); // wispy bottom tears
    px(ctx, -5, 16, 6, 10, c(pri));
    px(ctx, 5, 16, 6, 7, c(pri));
    // Floating spirit lantern scythe
    px(ctx, -21, -20, 3, 38, c('#CBD5E1'));
    px(ctx, -26, -20, 12, 4, c(acc));
    if (!options.silhouette) {
      px(ctx, -7, -18, 14, 8, '#020617'); // void face
      px(ctx, -5, -15, 3, 3, acc); // blazing eyes
      px(ctx, 2, -15, 3, 3, acc);
    }
  } else if (species.kind === 'humanoid_elemental') {
    // Elemental Humanoid Avatar with orbiting crystal shards!
    const orb = time * 4;
    px(ctx, -10, -24, 20, 13, c(pri)); // crowned head
    px(ctx, -12, -29, 4, 6, c(acc));
    px(ctx, 8, -29, 4, 6, c(acc));
    px(ctx, -12, -10, 24, 22, c(sec)); // armored chest
    px(ctx, -18, -6, 6, 14, c(pri)); // gauntlets
    px(ctx, 12, -6, 6, 14, c(pri));
    px(ctx, -8, 12, 6, 12, c(pri));
    px(ctx, 2, 12, 6, 12, c(pri));
    // Orbiting elemental diamonds
    px(ctx, Math.round(Math.cos(orb) * 20), Math.round(-6 + Math.sin(orb) * 10), 4, 4, c(acc));
    px(ctx, Math.round(Math.cos(orb + Math.PI) * 20), Math.round(-6 + Math.sin(orb + Math.PI) * 10), 4, 4, c('#FFFFFF'));
    if (!options.silhouette) {
      px(ctx, -6, -19, 12, 3, '#FEF08A'); // radiant visor
      px(ctx, -5, -4, 10, 8, '#0F172A');
      px(ctx, -3, -2, 6, 4, acc); // core crystal
    }
  } else if (species.kind === 'another_rider') {
    // "Another Rider" — twisted Kamen Rider rival with asymmetrical jagged horns & evil visor!
    const wave = Math.round(Math.sin(time * 9) * 2.5);
    // Ripped dark rival cape/scarf
    px(ctx, 10, -8 + wave * 0.4, 14, 5, c('#7F1D1D'));
    px(ctx, 18, -5 + wave, 10, 4, c('#450A0A'));
    // Asymmetrical twisted horns
    px(ctx, -9, -31, 4, 13, c('#A855F7'));
    px(ctx, 6, -27, 3, 9, c('#FACC15'));
    // Helmet
    px(ctx, -9, -19, 18, 14, c('#18181B'));
    px(ctx, -7, -21, 14, 3, c(pri));
    // Dark jagged shoulder armor
    px(ctx, -17, -6, 10, 8, c('#27272A'));
    px(ctx, 7, -6, 10, 8, c(pri));
    // Torso + cracked belt
    px(ctx, -10, -4, 20, 17, c('#09090B'));
    px(ctx, -6, -2, 12, 8, c(sec));
    px(ctx, -10, 10, 20, 4, c('#7F1D1D')); // scarred driver belt
    px(ctx, -4, 9, 8, 6, c('#A855F7'));
    // Legs
    px(ctx, -8, 14, 6, 11, c('#18181B'));
    px(ctx, 2, 14, 6, 11, c('#18181B'));
    px(ctx, -9, 22, 8, 4, c('#27272A'));
    px(ctx, 1, 22, 8, 4, c('#27272A'));
    // Jagged dark sword facing left!
    px(ctx, -20, -16, 4, 24, c('#EF4444'));
    px(ctx, -22, 6, 8, 3, c('#FACC15'));
    if (!options.silhouette) {
      // Sinister glowing eyes
      px(ctx, -6, -13, 5, 4, '#EF4444');
      px(ctx, 1, -13, 5, 4, '#A855F7');
      px(ctx, -4, -12, 2, 1, '#FEF08A');
      px(ctx, 3, -12, 2, 1, '#FFFFFF');
    }
  } else {
    // Kanji Shogun (final boss!)
    px(ctx, -20, -32, 7, 11, c('#FDE047'));
    px(ctx, -14, -24, 9, 5, c('#FACC15'));
    px(ctx, 13, -32, 7, 11, c('#FDE047'));
    px(ctx, 5, -24, 9, 5, c('#FACC15'));
    px(ctx, -15, -19, 30, 17, c('#27272A'));
    px(ctx, -10, -10, 20, 5, c('#09090B'));
    if (!options.silhouette) {
      px(ctx, -8, -9, 5, 3, '#C084FC');
      px(ctx, 3, -9, 5, 3, '#C084FC');
    }
    px(ctx, -20, -2, 40, 25, c(pri));
    px(ctx, -13, 2, 26, 17, c(sec));
    px(ctx, -6, 5, 12, 11, c(acc));
    px(ctx, -29, -20, 4, 42, c('#E4E4E7'));
    px(ctx, -31, 12, 8, 3, c('#FFD21E'));
  }

  // Root vines
  if (options.rooted && !options.silhouette) {
    px(ctx, -14, 10, 28, 4, '#22C55E');
    px(ctx, -10, 2, 3, 14, '#15803D');
    px(ctx, 7, 2, 3, 14, '#15803D');
  }

  ctx.restore();
}

export function drawMonsterPortrait(
  ctx: CanvasRenderingContext2D,
  species: MonsterSpecies,
  w: number,
  h: number,
  silhouette = false
) {
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = false;
  drawMonsterSprite(ctx, w / 2, h / 2 + 4, species, 0.4, {
    scale: species.isBoss ? 0.95 : 1.05,
    silhouette,
  });
}

export function drawActiveFx(ctx: CanvasRenderingContext2D, fx: ActiveFx) {
  const t = 1 - fx.timer / fx.duration;

  // EXCLUSIVE FULL-SCREEN OVERDRIVE FINISHER ANIMATION (N5 + JLPT Exam!)
  if (fx.element === 'exclusive') {
    ctx.save();
    // 1) Dramatic blackout vignette
    ctx.fillStyle = '#09090B';
    ctx.globalAlpha = Math.max(0, 0.86 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);

    // 2) Diagonal golden & crimson anime speedlines
    ctx.globalAlpha = Math.max(0, 0.9 - t * 0.45);
    for (let i = 0; i < 16; i++) {
      const ly = ((i * 19 + t * 240) % (RPG_H + 30)) - 15;
      ctx.fillStyle = i % 3 === 0 ? '#EF4444' : '#FFD21E';
      ctx.fillRect(0, Math.round(ly), RPG_W, i % 2 === 0 ? 2 : 1);
    }

    // 3) Expanding golden shockwave ring
    const rad = 14 + t * 145;
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = Math.max(1, 5 * (1 - t));
    ctx.beginPath();
    ctx.arc(RPG_W / 2, RPG_H / 2, rad, 0, Math.PI * 2);
    ctx.stroke();

    // 4) Massive center kanji cut-in flash
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.translate(RPG_W / 2, RPG_H / 2 - 4);
    const sc = 0.8 + t * 0.65;
    ctx.scale(sc, sc);
    ctx.font = '900 58px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#DC2626';
    ctx.fillText('雷極', 3, 3);
    ctx.fillStyle = '#FFD21E';
    ctx.fillText('雷極', 0, 0);
    ctx.restore();

    // 5) Twin jagged lightning bolts & X-slashes over every living foe
    for (const tgt of fx.targets) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * 0.82);
      px(ctx, tgt.x - 8, 0, 16, tgt.y + 24, '#FFD21E');
      px(ctx, tgt.x - 4, 0, 8, tgt.y + 24, '#FFFFFF');
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(tgt.x - 28, tgt.y - 26);
      ctx.lineTo(tgt.x + 28, tgt.y + 26);
      ctx.moveTo(tgt.x + 28, tgt.y - 26);
      ctx.lineTo(tgt.x - 28, tgt.y + 26);
      ctx.stroke();
      ctx.restore();
    }
    return;
  }

  // COMBINATIONAL ELEMENTAL SKILL ANIMATIONS
  if (fx.element === 'enpuu') {
    // 炎風 Inferno Gale: spinning fire + wind cyclone sweeping across the battlefield
    const cx = 74 + t * (RPG_W - 108);
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const bandY = 104 - i * 14;
      const sway = Math.sin(t * 20 + i * 1.15) * (8 + i * 2.2);
      const halfW = 14 + i * 6 + Math.sin(t * 14 + i) * 4;
      ctx.globalAlpha = Math.max(0, (1 - t * 0.65) * 0.85);
      px(ctx, cx + sway - halfW, bandY, halfW * 2, 7, i % 2 === 0 ? '#EA580C' : '#10B981');
      px(ctx, cx + sway - halfW * 0.55, bandY + 1, halfW * 1.1, 4, i % 2 === 0 ? '#FDE047' : '#A7F3D0');
    }
    // Fiery wind ribbons orbiting targets
    ctx.globalAlpha = Math.max(0, 1 - t * 0.72);
    for (const tgt of fx.targets) {
      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = k === 0 ? '#F97316' : '#34D399';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(tgt.x, tgt.y + 4, 24 + t * 14, 9 + k * 5, (k === 0 ? 1 : -1) * t * 3.5, 0, Math.PI * 1.5);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.1) * Math.PI));
    ctx.font = '900 34px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#065F46';
    ctx.fillText('炎風', RPG_W / 2 + 2, 34);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('炎風', RPG_W / 2, 32);
    ctx.restore();
    return;
  }

  if (fx.element === 'raiu') {
    // 嵐雷 Storm Surge: sweeping blue tsunami wave + forked golden lightning bolts on all targets
    const waveX = Math.min(RPG_W + 40, -30 + t * (RPG_W + 90));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.78 * (1 - t * 0.55));
    px(ctx, 0, 74, waveX, 34, '#0284C7');
    px(ctx, Math.max(0, waveX - 42), 68, 42, 10, '#38BDF8');
    px(ctx, Math.max(0, waveX - 18), 64, 18, 6, '#E0F2FE');
    // Rain streaks
    for (let r = 0; r < 14; r++) {
      const rx = ((r * 27 + t * 190) % RPG_W);
      const ry = ((r * 19 + t * 230) % RPG_H);
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 11);
      ctx.stroke();
    }
    // Forked lightning bolts hitting every enemy
    for (const tgt of fx.targets) {
      ctx.globalAlpha = Math.max(0, 1 - t * 0.78);
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(tgt.x - 6, 0);
      ctx.lineTo(tgt.x + 8, tgt.y * 0.35);
      ctx.lineTo(tgt.x - 7, tgt.y * 0.68);
      ctx.lineTo(tgt.x, tgt.y + 8);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Splash ring
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(tgt.x, tgt.y + 12, 10 + t * 24, 5 + t * 6, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.1) * Math.PI));
    ctx.font = '900 34px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#075985';
    ctx.fillText('嵐雷', RPG_W / 2 + 2, 34);
    ctx.fillStyle = '#FEF08A';
    ctx.fillText('嵐雷', RPG_W / 2, 32);
    ctx.restore();
    return;
  }

  if (fx.element === 'shinryu') {
    // 森川 Verdant Cascade: rising emerald vines + flowing turquoise river arcs over every foe
    ctx.save();
    for (const tgt of fx.targets) {
      ctx.globalAlpha = Math.max(0, 1 - t * 0.7);
      // Rising tangled vines
      for (let v = -1; v <= 1; v++) {
        ctx.strokeStyle = v === 0 ? '#22C55E' : '#15803D';
        ctx.lineWidth = v === 0 ? 3.5 : 2.5;
        ctx.beginPath();
        const baseX = tgt.x + v * 11;
        const height = 42 * Math.min(1, t * 2.2);
        ctx.moveTo(baseX, tgt.y + 20);
        ctx.quadraticCurveTo(baseX - v * 14 + Math.sin(t * 16) * 5, tgt.y + 20 - height * 0.55, tgt.x + v * 4, tgt.y + 20 - height);
        ctx.stroke();
      }
      // Swirling river ribbon wrapping the vines
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tgt.x, tgt.y + 2, 18 + t * 12, t * 5, t * 5 + Math.PI * 1.35);
      ctx.stroke();
      // Floating leaves/droplets
      for (let p = 0; p < 4; p++) {
        const ang = t * 5 + (Math.PI * 2 * p) / 4;
        const lx = tgt.x + Math.cos(ang) * (14 + t * 16);
        const ly = tgt.y - t * 20 + Math.sin(ang) * 8;
        px(ctx, lx - 2, ly - 1, 4, 3, p % 2 === 0 ? '#86EFAC' : '#BAE6FD');
      }
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.1) * Math.PI));
    ctx.font = '900 34px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#14532D';
    ctx.fillText('森川', RPG_W / 2 + 2, 34);
    ctx.fillStyle = '#A7F3D0';
    ctx.fillText('森川', RPG_W / 2, 32);
    ctx.restore();
    return;
  }

  if (fx.element === 'jouki') {
    // 蒸気 Steam Mirage: colliding crimson & azure crescents bursting into expanding vapor shockwave rings
    const midX = fx.targets.reduce((acc, p) => acc + p.x, 0) / Math.max(1, fx.targets.length);
    const midY = fx.targets.reduce((acc, p) => acc + p.y, 0) / Math.max(1, fx.targets.length);
    ctx.save();
    if (t < 0.42) {
      const p = t / 0.42;
      const fireX = midX - 68 * (1 - p);
      const waterX = midX + 68 * (1 - p);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(fireX, midY, 22, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
      ctx.strokeStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.arc(waterX, midY, 22, Math.PI * 0.45, Math.PI * 1.55);
      ctx.stroke();
    } else {
      const bt = (t - 0.42) / 0.58;
      // Expanding white vapor shockwave rings
      for (let ring = 0; ring < 3; ring++) {
        const rr = Math.max(2, (bt * 95) - ring * 18);
        ctx.globalAlpha = Math.max(0, (1 - bt) * (0.9 - ring * 0.2));
        ctx.strokeStyle = ring === 0 ? '#FFFFFF' : ring === 1 ? '#E2E8F0' : '#FDA4AF';
        ctx.lineWidth = Math.max(1.5, (5 - ring) * (1 - bt * 0.5));
        ctx.beginPath();
        ctx.arc(midX, midY, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Rising steam plumes on each target
      for (const tgt of fx.targets) {
        ctx.globalAlpha = Math.max(0, (1 - bt) * 0.85);
        px(ctx, tgt.x - 10, tgt.y - bt * 28, 20, 14, '#F8FAFC');
        px(ctx, tgt.x - 6, tgt.y - 6 - bt * 34, 12, 10, '#E2E8F0');
      }
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.1) * Math.PI));
    ctx.font = '900 34px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#334155';
    ctx.fillText('蒸気', RPG_W / 2 + 2, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('蒸気', RPG_W / 2, 32);
    ctx.restore();
    return;
  }

  // -------------------------------------------------------------------------
  // 10 THEMED FULL-SCREEN OVERDRIVE ULTIMATES
  // -------------------------------------------------------------------------
  if (fx.element === 'darkness') {
    // 闇滅 Abyssal Eclipse: void blackout, swirling dark eclipse vortex & shadow claw slashes
    ctx.save();
    ctx.fillStyle = '#090214';
    ctx.globalAlpha = Math.max(0, 0.9 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    const ex = RPG_W * 0.62;
    const ey = RPG_H * 0.48;
    for (let r = 0; r < 5; r++) {
      ctx.globalAlpha = Math.max(0, 0.85 - r * 0.12) * (1 - t * 0.35);
      ctx.strokeStyle = r % 2 === 0 ? '#A855F7' : '#312E81';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, ey, 14 + r * 12 + t * 22, t * 7 + r, t * 7 + r + Math.PI * 1.35);
      ctx.stroke();
    }
    // Eclipse orb
    ctx.globalAlpha = Math.max(0, 1 - t * 0.4);
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(ex, ey, 22 + Math.sin(t * 12) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E9D5FF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Shadow claw slashes across every target
    for (const tgt of fx.targets) {
      for (let c = -1; c <= 1; c++) {
        ctx.strokeStyle = c === 0 ? '#FFFFFF' : '#9333EA';
        ctx.lineWidth = c === 0 ? 2 : 3.5;
        ctx.beginPath();
        ctx.moveTo(tgt.x - 24, tgt.y - 22 + c * 9);
        ctx.lineTo(tgt.x + 24, tgt.y + 22 + c * 9);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 50px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#581C87';
    ctx.fillText('闇滅', RPG_W / 2 + 3, RPG_H / 2 + 3);
    ctx.fillStyle = '#F3E8FF';
    ctx.fillText('闇滅', RPG_W / 2, RPG_H / 2);
    ctx.restore();
    return;
  }

  if (fx.element === 'moon') {
    // 月牙 Crescent Fang: midnight sky + giant glowing crescent moon wave sweeping across enemies
    ctx.save();
    ctx.fillStyle = '#0B1120';
    ctx.globalAlpha = Math.max(0, 0.85 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    // Giant backdrop moon
    ctx.globalAlpha = Math.max(0, 0.45 * (1 - t * 0.4));
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(178, 34, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0B1120';
    ctx.beginPath();
    ctx.arc(187, 30, 21, 0, Math.PI * 2);
    ctx.fill();
    // Sweeping giant crescent fang blade!
    const mx = 36 + t * (RPG_W - 20);
    ctx.globalAlpha = Math.max(0, 1 - t * 0.45);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(mx - 28, RPG_H / 2, 54, -Math.PI * 0.48, Math.PI * 0.48);
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(mx - 26, RPG_H / 2, 54, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    // Mini crescent slashes over every target
    for (const tgt of fx.targets) {
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(tgt.x - 10, tgt.y, 20 + t * 8, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 48px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1D4ED8';
    ctx.fillText('月牙', RPG_W / 2 + 2, RPG_H / 2 + 2);
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText('月牙', RPG_W / 2, RPG_H / 2);
    ctx.restore();
    return;
  }

  if (fx.element === 'sun') {
    // 日輪 Solar Halo: scorching golden solar disc + spinning rays + heatwave flare
    ctx.save();
    ctx.fillStyle = '#431407';
    ctx.globalAlpha = Math.max(0, 0.85 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    const sx = RPG_W * 0.56;
    const sy = RPG_H * 0.48;
    // Spinning solar rays
    ctx.globalAlpha = Math.max(0, 0.78 * (1 - t * 0.35));
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + t * 3.2;
      ctx.strokeStyle = i % 2 === 0 ? '#FACC15' : '#FB923C';
      ctx.lineWidth = i % 2 === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * 18, sy + Math.sin(a) * 18);
      ctx.lineTo(sx + Math.cos(a) * (105 + t * 50), sy + Math.sin(a) * (105 + t * 50));
      ctx.stroke();
    }
    // Blazing sun core
    const rad = 18 + Math.sin(t * Math.PI) * 34;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(sx, sy, rad + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(sx, sy, rad * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 50px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9A3412';
    ctx.fillText('日輪', RPG_W / 2 + 3, RPG_H / 2 + 3);
    ctx.fillStyle = '#FEF9C3';
    ctx.fillText('日輪', RPG_W / 2, RPG_H / 2);
    ctx.restore();
    return;
  }

  if (fx.element === 'flame_breath') {
    // 炎呼 Flame Breathing: sweeping crimson-gold fire ribbon dragon across the arena
    ctx.save();
    ctx.fillStyle = '#240505';
    ctx.globalAlpha = Math.max(0, 0.8 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    // Waving blazing dragon arc
    const progress = Math.min(1, t * 1.25);
    ctx.lineCap = 'round';
    for (let layer = 0; layer < 3; layer++) {
      ctx.strokeStyle = layer === 0 ? '#DC2626' : layer === 1 ? '#F97316' : '#FEF08A';
      ctx.lineWidth = layer === 0 ? 18 : layer === 1 ? 11 : 5;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const u = (i / 18) * progress;
        const x = 32 + u * (RPG_W - 40);
        const y = RPG_H * 0.52 + Math.sin(u * Math.PI * 3.5 - t * 10) * 26;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Floating embers
    for (let e = 0; e < 18; e++) {
      const ex = (e * 17 + t * 150) % RPG_W;
      const ey = RPG_H - ((e * 13 + t * 140) % RPG_H);
      px(ctx, ex, ey, 3, 3, e % 2 === 0 ? '#FDE047' : '#FB923C');
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 48px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7F1D1D';
    ctx.fillText('炎呼', RPG_W / 2 + 3, 44);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('炎呼', RPG_W / 2, 42);
    ctx.restore();
    return;
  }

  if (fx.element === 'thunder_breath') {
    // 雷呼 Thunder Breathing: pitch-black flash + jagged golden thunder dome + diagonal bolt dash
    ctx.save();
    ctx.fillStyle = '#070A18';
    ctx.globalAlpha = Math.max(0, 0.88 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    // Horizontal thunder godspeed dash line
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 10 * (1 - t * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, RPG_H * 0.56);
    ctx.lineTo(RPG_W * Math.min(1, t * 2.2), RPG_H * 0.44);
    ctx.stroke();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.stroke();
    // Multiple jagged lightning strikes across targets
    for (const tgt of fx.targets) {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(tgt.x - 10, 0);
      ctx.lineTo(tgt.x + 12, tgt.y * 0.3);
      ctx.lineTo(tgt.x - 11, tgt.y * 0.62);
      ctx.lineTo(tgt.x + 5, tgt.y + 18);
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 50px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1E3A8A';
    ctx.fillText('雷呼', RPG_W / 2 + 3, RPG_H / 2 + 2);
    ctx.fillStyle = '#FEF08A';
    ctx.fillText('雷呼', RPG_W / 2, RPG_H / 2);
    ctx.restore();
    return;
  }

  if (fx.element === 'flash_breath') {
    // 閃呼 Flash Breathing: blinding hyper-speed golden-white crisscrossing light cuts
    ctx.save();
    ctx.fillStyle = '#18181B';
    ctx.globalAlpha = Math.max(0, 0.85 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    const cuts = 10;
    for (let i = 0; i < cuts; i++) {
      if (t * cuts < i * 0.5) continue;
      const y1 = ((i * 29) % RPG_H);
      const y2 = RPG_H - ((i * 23) % RPG_H);
      ctx.globalAlpha = Math.max(0, 1 - t * 0.55);
      ctx.strokeStyle = i % 2 === 0 ? '#FDE047' : '#FFFFFF';
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(0, y1);
      ctx.lineTo(RPG_W, y2);
      ctx.stroke();
    }
    // Starburst flash at center
    ctx.globalAlpha = Math.max(0, Math.sin(t * Math.PI));
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(RPG_W * 0.6, RPG_H * 0.5, 16 + t * 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '900 48px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#CA8A04';
    ctx.fillText('閃呼', RPG_W / 2 + 2, RPG_H / 2 + 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('閃呼', RPG_W / 2, RPG_H / 2);
    ctx.restore();
    return;
  }

  if (fx.element === 'quirk') {
    // 個性 Quirk Smash: emerald bio-electric lightning + crimson vein flash + massive punch shockwave rings
    ctx.save();
    ctx.fillStyle = '#052E16';
    ctx.globalAlpha = Math.max(0, 0.85 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    const ox = RPG_W * 0.55;
    const oy = RPG_H * 0.52;
    // Expanding emerald/white shockwave rings
    for (let r = 0; r < 4; r++) {
      const rr = Math.max(4, t * 140 - r * 20);
      ctx.globalAlpha = Math.max(0, 1 - t * 0.65);
      ctx.strokeStyle = r === 0 ? '#FFFFFF' : r % 2 === 0 ? '#34D399' : '#EF4444';
      ctx.lineWidth = Math.max(1.5, 6 - r);
      ctx.beginPath();
      ctx.arc(ox, oy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Full-cowling emerald bio-lightning arcs
    for (let b = 0; b < 6; b++) {
      const a = (Math.PI * 2 * b) / 6 + t * 4;
      ctx.strokeStyle = b % 2 === 0 ? '#10B981' : '#A7F3D0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + Math.cos(a) * 32, oy + Math.sin(a) * 28);
      ctx.lineTo(ox + Math.cos(a + 0.25) * 62, oy + Math.sin(a + 0.25) * 44);
      ctx.stroke();
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 48px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#064E3B';
    ctx.fillText('個性', RPG_W / 2 + 3, RPG_H / 2 + 3);
    ctx.fillStyle = '#6EE7B7';
    ctx.fillText('個性', RPG_W / 2, RPG_H / 2);
    ctx.restore();
    return;
  }

  if (fx.element === 'kamehame') {
    // 亀波 Kame Energy Wave: glowing charge orb erupting into a huge roaring blue-white beam across the screen!
    ctx.save();
    ctx.fillStyle = '#082F49';
    ctx.globalAlpha = Math.max(0, 0.8 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    const beamY = 66;
    const beamStartX = 62;
    const pulse = Math.sin(t * 48) * 3.5;
    if (t < 0.28) {
      // Charging orb between Rider's hands
      const p = t / 0.28;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(beamStartX, beamY, 8 + p * 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(beamStartX, beamY, 4 + p * 7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bt = (t - 0.28) / 0.72;
      const beamLen = Math.min(RPG_W - beamStartX + 10, bt * (RPG_W * 1.45));
      const beamH = (26 + pulse) * (bt > 0.75 ? Math.max(0.15, (1 - bt) * 4) : 1);
      // Outer cyan beam body
      px(ctx, beamStartX, beamY - beamH / 2, beamLen, beamH, '#0EA5E9');
      // Middle bright sky beam
      px(ctx, beamStartX, beamY - beamH * 0.34, beamLen, beamH * 0.68, '#7DD3FC');
      // Incandescent pure white core
      px(ctx, beamStartX, beamY - beamH * 0.18, beamLen, beamH * 0.36, '#FFFFFF');
      // Swirling energy rings along the beam
      for (let r = 0; r < 5; r++) {
        const rx = beamStartX + ((bt * 260 + r * 38) % Math.max(10, beamLen));
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(rx, beamY, 4, beamH * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Massive origin sphere
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(beamStartX, beamY, beamH * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(beamStartX, beamY, beamH * 0.44, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 44px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#075985';
    ctx.fillText('亀波', RPG_W / 2 + 2, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('亀波', RPG_W / 2, 26);
    ctx.restore();
    return;
  }

  if (fx.element === 'meteor') {
    // 星墜 Meteor Fall: starlit blackout sky + diagonal flaming meteors crashing into targets
    ctx.save();
    ctx.fillStyle = '#1C0A05';
    ctx.globalAlpha = Math.max(0, 0.85 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    for (let m = 0; m < 6; m++) {
      const mt = Math.max(0, Math.min(1, t * 1.6 - m * 0.1));
      if (mt <= 0) continue;
      const destX = 110 + (m * 24) % 120;
      const destY = 66 + (m % 2) * 18;
      const sx = destX - 95;
      const sy = -18;
      const mx = sx + (destX - sx) * mt;
      const my = sy + (destY - sy) * mt;
      // Blazing tail
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(mx - 28, my - 22);
      ctx.lineTo(mx, my);
      ctx.stroke();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 3;
      ctx.stroke();
      // Meteor core
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(mx, my, 6, 0, Math.PI * 2);
      ctx.fill();
      if (mt > 0.88) {
        ctx.strokeStyle = '#FEF9C3';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(destX, destY, (mt - 0.88) * 180, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 46px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7C2D12';
    ctx.fillText('星墜', RPG_W / 2 + 2, 34);
    ctx.fillStyle = '#FDE047';
    ctx.fillText('星墜', RPG_W / 2, 32);
    ctx.restore();
    return;
  }

  if (fx.element === 'ice') {
    // 氷龍 Frost Dragon: icy frost tint, blizzard streaks & crystalline ice spikes erupting on targets
    ctx.save();
    ctx.fillStyle = '#083344';
    ctx.globalAlpha = Math.max(0, 0.8 * Math.sin(Math.min(1, t) * Math.PI));
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    // Blizzard snow/ice wind streaks
    for (let i = 0; i < 20; i++) {
      const bx = RPG_W - ((i * 23 + t * 240) % (RPG_W + 40));
      const by = (i * 11 + t * 90) % RPG_H;
      px(ctx, bx, by, 10, 2, i % 2 === 0 ? '#ECFEFF' : '#67E8F9');
    }
    // Giant jagged ice crystals erupting on every enemy
    for (const tgt of fx.targets) {
      const grow = Math.min(1, t * 2.4);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 0.65) * 2.5);
      for (let s = -1; s <= 1; s++) {
        const cx = tgt.x + s * 10;
        const h = (s === 0 ? 44 : 30) * grow;
        ctx.fillStyle = s === 0 ? '#A5F3FC' : '#06B6D4';
        ctx.beginPath();
        ctx.moveTo(cx - 6, tgt.y + 18);
        ctx.lineTo(cx, tgt.y + 18 - h);
        ctx.lineTo(cx + 6, tgt.y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = Math.max(0, Math.sin(Math.min(1, t * 1.15) * Math.PI));
    ctx.font = '900 48px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0E7490';
    ctx.fillText('氷龍', RPG_W / 2 + 2, 34);
    ctx.fillStyle = '#ECFEFF';
    ctx.fillText('氷龍', RPG_W / 2, 32);
    ctx.restore();
    return;
  }

  // UPGRADED FULL-ARENA ELEMENTAL AoE EFFECTS
  if (fx.element === 'water' || fx.element === 'river') {
    const waveX = Math.min(RPG_W + 30, 32 + t * (RPG_W + 50));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.85 * (1 - t * 0.45));
    px(ctx, 0, 74, waveX, 34, fx.element === 'river' ? '#1D4ED8' : '#0284C7');
    px(ctx, Math.max(0, waveX - 38), 66, 38, 12, '#38BDF8');
    px(ctx, Math.max(0, waveX - 18), 62, 18, 6, '#E0F2FE');
    for (let s = 0; s < 10; s++) {
      const sx = Math.max(0, waveX - 8 - s * 16);
      const sy = 62 + Math.sin(t * 22 + s) * 8;
      px(ctx, sx, sy, 4, 4, '#FFFFFF');
    }
    ctx.restore();
  } else if (fx.element === 'wind') {
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const wy = 24 + i * 16;
      const wx = ((t * 360 + i * 48) % (RPG_W + 60)) - 30;
      ctx.globalAlpha = Math.max(0, 1 - t * 0.6);
      ctx.strokeStyle = i % 2 === 0 ? '#10B981' : '#D1FAE5';
      ctx.lineWidth = i % 2 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(wx - 44, wy);
      ctx.quadraticCurveTo(wx - 12, wy - 8, wx + 22, wy + 2);
      ctx.stroke();
    }
    ctx.restore();
  } else if (fx.element === 'fire') {
    ctx.save();
    for (let e = 0; e < 12; e++) {
      const ex = 80 + ((e * 17 + t * 80) % 150);
      const ey = 104 - ((t * 95 + e * 15) % 62);
      ctx.globalAlpha = Math.max(0, 1 - t * 0.6);
      px(ctx, ex, ey, 4, 6, e % 2 === 0 ? '#F97316' : '#FEF08A');
    }
    ctx.restore();
  }

  for (const tgt of fx.targets) {
    const ex = tgt.x;
    const ey = tgt.y;

    if (fx.kanji) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t * 0.9);
      const scale = 0.75 + t * 0.55;
      ctx.translate(ex, ey - 10);
      ctx.scale(scale, scale);
      ctx.fillStyle = fx.color;
      ctx.font = `900 ${fx.targets.length > 1 ? 30 : 42}px "Noto Sans JP", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fx.kanji, 2, 2);
      ctx.fillStyle = fx.accent;
      ctx.fillText(fx.kanji, 0, 0);
      ctx.restore();
    }

    if (fx.element === 'dual') {
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = '#FFD21E';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(ex - 20, ey - 18);
      ctx.lineTo(ex + 20, ey + 18);
      ctx.stroke();

      ctx.strokeStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(ex + 20, ey - 18);
      ctx.lineTo(ex - 20, ey + 18);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.element === 'slash' || fx.element === 'wind') {
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.strokeStyle = fx.accent;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(ex - 22, ey + 18);
      ctx.lineTo(ex + 22, ey - 18);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.element === 'lightning' || fx.element === 'kick') {
      ctx.globalAlpha = Math.max(0, 1 - t * 0.85);
      px(ctx, ex - 6, 0, 12, ey + 20, '#FEF08A');
      px(ctx, ex - 3, 0, 6, ey + 20, '#FFFFFF');
      ctx.globalAlpha = 1;
    } else if (fx.element === 'fire') {
      ctx.globalAlpha = Math.max(0, 1 - t * 0.65);
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ex, ey + 4, 8 + t * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.element === 'water' || fx.element === 'river') {
      ctx.globalAlpha = Math.max(0, 1 - t * 0.7);
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(ex, ey + 12, 10 + t * 24, 5 + t * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.element === 'wood') {
      ctx.globalAlpha = Math.max(0, 1 - t * 0.7);
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ex - 14, ey + 18);
      ctx.quadraticCurveTo(ex, ey - 14 * Math.min(1, t * 2), ex + 14, ey + 18);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

export function renderBattleScene(ctx: CanvasRenderingContext2D, state: BattleSceneState) {
  ctx.imageSmoothingEnabled = false;
  ctx.save();

  if (state.shake > 0) {
    const sx = (Math.random() - 0.5) * state.shake * 8;
    const sy = (Math.random() - 0.5) * state.shake * 6;
    ctx.translate(Math.round(sx), Math.round(sy));
  }

  drawStageBackground(ctx, state.stage, state.time);

  // Draw Rider hero with death collapse & permanent-until-wave-end Aura!
  drawRiderSprite(ctx, 56, 58, state.skin, state.weapon, state.time, {
    hurt: state.riderHurt > 0,
    guard: state.riderGuard,
    lunge: state.riderLunge,
    lungeTargetX: state.riderLungeX,
    defeated: state.riderDefeated,
    deathProgress: state.riderDeathProgress,
    aura: state.activeAura,
  });

  // Sort enemies back-to-front by Y for crisp JRPG depth overlap
  const ordered = [...state.enemies].sort((a, b) => a.y - b.y);
  for (const en of ordered) {
    if (en.defeated) continue;
    const isSelected = en.uid === state.selectedUid;
    drawMonsterSprite(ctx, en.x, en.y, en.species, state.time, {
      hurt: en.hurt > 0,
      lunge: en.lunge,
      rooted: en.rooted,
    });

    // Mini crisp pixel HP bar above every living enemy
    const barW = en.species.isBoss ? 44 : 28;
    const barY = en.y - (en.species.isBoss ? 42 : 24);
    const pct = Math.max(0, en.hp / en.maxHp);
    px(ctx, en.x - barW / 2 - 1, barY - 1, barW + 2, 5, '#09090B');
    px(ctx, en.x - barW / 2, barY, barW, 3, '#3F3F46');
    px(
      ctx,
      en.x - barW / 2,
      barY,
      Math.max(1, Math.round(barW * pct)),
      3,
      en.species.isBoss ? '#F43F5E' : pct > 0.4 ? '#4ADE80' : '#FB923C'
    );

    // Bouncing golden pixel target pointer above selected monster!
    if (isSelected) {
      const py = barY - 7 + Math.round(Math.sin(state.time * 10) * 2);
      px(ctx, en.x - 4, py - 2, 8, 2, '#FFD21E');
      px(ctx, en.x - 3, py, 6, 2, '#FFD21E');
      px(ctx, en.x - 1, py + 2, 2, 2, '#FFD21E');
    }
  }

  if (state.fx) {
    drawActiveFx(ctx, state.fx);
  }

  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    px(ctx, pt.x, pt.y, pt.size, pt.size, pt.color);
  }
  ctx.globalAlpha = 1;

  for (const pop of state.popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, (pop.life / pop.maxLife) * 1.4));
    ctx.font = pop.big ? 'bold 13px "Silkscreen", monospace' : 'bold 9px "Silkscreen", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#09090B';
    ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
  }
  ctx.globalAlpha = 1;

  if (state.flash > 0) {
    ctx.fillStyle = state.flashColor;
    ctx.globalAlpha = Math.min(0.6, state.flash);
    ctx.fillRect(0, 0, RPG_W, RPG_H);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}
