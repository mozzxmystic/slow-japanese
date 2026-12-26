// Lightweight retro 8-bit/16-bit chiptune synthesizer using Web Audio API

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function beep(
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType = 'square',
  gainPeak = 0.08,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export type RpgSfx =
  | 'select'
  | 'slash'
  | 'dualSlash'
  | 'fire'
  | 'water'
  | 'river'
  | 'wood'
  | 'wind'
  | 'lightning'
  | 'crit'
  | 'hurt'
  | 'guard'
  | 'victory'
  | 'defeat'
  | 'henshin';

export function playRpgSfx(kind: RpgSfx, muted = false): void {
  if (muted) return;
  switch (kind) {
    case 'select':
      beep(620, 760, 0.05, 'square', 0.045);
      break;
    case 'slash':
      beep(420, 110, 0.12, 'sawtooth', 0.07);
      beep(880, 320, 0.08, 'square', 0.04, 0.02);
      break;
    case 'dualSlash':
      beep(520, 140, 0.1, 'sawtooth', 0.07);
      beep(780, 190, 0.12, 'square', 0.06, 0.09);
      break;
    case 'fire':
      beep(240, 90, 0.25, 'sawtooth', 0.08);
      beep(480, 160, 0.2, 'triangle', 0.06, 0.05);
      break;
    case 'water':
      beep(340, 620, 0.16, 'sine', 0.08);
      beep(520, 220, 0.2, 'triangle', 0.06, 0.1);
      break;
    case 'river':
      beep(320, 680, 0.12, 'triangle', 0.06);
      beep(400, 760, 0.12, 'triangle', 0.06, 0.1);
      beep(480, 860, 0.14, 'triangle', 0.07, 0.2);
      break;
    case 'wood':
      beep(190, 290, 0.14, 'square', 0.055);
      beep(280, 420, 0.16, 'triangle', 0.06, 0.08);
      break;
    case 'wind':
      beep(760, 260, 0.16, 'triangle', 0.06);
      beep(980, 340, 0.16, 'sine', 0.05, 0.07);
      break;
    case 'lightning':
      beep(1120, 180, 0.12, 'square', 0.09);
      beep(880, 120, 0.16, 'sawtooth', 0.08, 0.08);
      beep(1400, 220, 0.24, 'square', 0.07, 0.16);
      break;
    case 'crit':
      beep(784, 1175, 0.08, 'square', 0.06);
      beep(1046, 1568, 0.12, 'square', 0.06, 0.06);
      break;
    case 'hurt':
      beep(200, 80, 0.18, 'sawtooth', 0.085);
      break;
    case 'guard':
      beep(330, 440, 0.1, 'triangle', 0.06);
      beep(440, 587, 0.12, 'triangle', 0.05, 0.06);
      break;
    case 'henshin':
      beep(392, 523, 0.1, 'square', 0.06, 0);
      beep(523, 659, 0.1, 'square', 0.06, 0.09);
      beep(659, 784, 0.1, 'square', 0.06, 0.18);
      beep(784, 1046, 0.24, 'sawtooth', 0.075, 0.27);
      break;
    case 'victory':
      [523, 659, 784, 1046].forEach((n, i) => {
        beep(n, n * 1.01, i === 3 ? 0.35 : 0.12, 'square', 0.065, i * 0.11);
      });
      break;
    case 'defeat':
      [392, 349, 311, 261].forEach((n, i) => {
        beep(n, n * 0.92, 0.2, 'sawtooth', 0.055, i * 0.15);
      });
      break;
  }
}
