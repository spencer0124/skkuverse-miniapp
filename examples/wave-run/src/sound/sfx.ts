import { createSoundBank, type Cue } from '../kit/sound';
import type { Tone } from './zzfx';

type ToneName = keyof typeof TONES;
export type CueName = keyof typeof CUES;

const TONES = {
  blip: [0.5, 0, 420, 0, 0.03, 0.05, 0, 0, 6],
  note: [0.35, 0, 880, 0, 0.05, 0.07, 0, 0],
  chime: [0.35, 0, 880, 0, 0.12, 0.22, 0, 0],
  sweep: [0.4, 0, 760, 0, 0.03, 0.09, 1, 1, -8],
  thud: [0.9, 0, 90, 0, 0.02, 0.12, 0, 1, -0.4, 0, 0, 0, 0, 0.2],
  spray: [0.2, 0, 2000, 0, 0.005, 0.07, 4, 1, 0, 0, 0, 0, 0, 1],
  crunch: [0.6, 0, 500, 0, 0.04, 0.2, 4, 1, -2],
  buzz: [0.5, 0, 220, 0, 0.08, 0.2, 0, 0, -0.6, 0, 0, 0, 0, 0, 0, 0.1],
} satisfies Record<string, Tone>;

const CUES = {
  jump: { notes: [{ tone: 'blip' }], jitter: 0.04 },
  doubleJump: { notes: [{ tone: 'blip', semitones: 5 }], jitter: 0.04 },
  dive: { notes: [{ tone: 'sweep' }], jitter: 0.05 },
  land: { notes: [{ tone: 'thud' }], jitter: 0.06 },
  splash: { notes: [{ tone: 'spray' }], jitter: 0.15 },
  milestone: { notes: [{ tone: 'note' }, { tone: 'note', semitones: 7, at: 0.08 }] },
  thousand: {
    notes: [
      { tone: 'note' },
      { tone: 'note', semitones: 4, at: 0.07 },
      { tone: 'note', semitones: 7, at: 0.14 },
      { tone: 'chime', semitones: 12, at: 0.21 },
    ],
  },
  crash: { notes: [{ tone: 'crunch' }, { tone: 'buzz' }] },
} satisfies Record<string, Cue<ToneName>>;

const bank = createSoundBank(TONES, CUES);

export const unlockSound = (): void => bank.unlockSound();

export const silenceSound = (silent: boolean): void => bank.silence(silent);

export const playSound = (name: CueName): void => bank.playSound(name);
