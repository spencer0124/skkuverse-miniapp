/**
 * iOS opens audio only inside a tap, so nothing plays until `unlockSound()` is
 * called from one. The session is `ambient`: the ring/silent switch silences
 * it, and music the player has on keeps playing underneath.
 */
import { renderTone, type Tone } from './zzfx';

export interface Note<ToneName extends string = string> {
  tone: ToneName;
  semitones?: number;
  at?: number;
  level?: number;
}

export interface Cue<ToneName extends string = string> {
  notes: readonly Note<ToneName>[];
  jitter?: number;
}

export interface SoundBank<CueName extends string> {
  unlockSound(): void;
  silence(silent: boolean): void;
  playSound(name: CueName, semitones?: number): void;
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
  interface Navigator {
    audioSession?: { type: string };
  }
}

export function createSoundBank<
  const Tones extends Record<string, Tone>,
  const Cues extends Record<string, Cue<Extract<keyof Tones, string>>>,
>(tones: Tones, cues: Cues): SoundBank<Extract<keyof Cues, string>> {
  type ToneName = Extract<keyof Tones, string>;
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let silent = false;
  const buffers = new Map<ToneName, AudioBuffer>();

  return {
    unlockSound(): void {
      try {
        if (!ctx) {
          if (navigator.audioSession) navigator.audioSession.type = 'ambient';
          const Ctx = window.AudioContext ?? window.webkitAudioContext;
          if (!Ctx) return;
          ctx = new Ctx();
          out = ctx.createGain();
          out.connect(ctx.destination);
          for (const [name, tone] of Object.entries(tones) as [ToneName, Tone][]) {
            const samples = renderTone(tone, ctx.sampleRate);
            const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
            buffer.getChannelData(0).set(samples);
            buffers.set(name, buffer);
          }
        }
        if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      } catch {}
    },

    silence(value: boolean): void {
      silent = value;
      if (!ctx) return;
      void (value ? ctx.suspend() : ctx.resume()).catch(() => {});
    },

    playSound(name: Extract<keyof Cues, string>, semitones = 0): void {
      if (silent || !ctx || !out) return;
      // iOS suspends the context when the app goes to the background.
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      const cue: Cue<ToneName> | undefined = cues[name];
      if (!cue) return;
      const spread = cue.jitter ? 1 + (Math.random() * 2 - 1) * cue.jitter : 1;
      const now = ctx.currentTime;
      try {
        for (const note of cue.notes) {
          const buffer = buffers.get(note.tone);
          if (!buffer) continue;
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = 2 ** (((note.semitones ?? 0) + semitones) / 12) * spread;
          const gain = ctx.createGain();
          gain.gain.value = note.level ?? 1;
          source.connect(gain).connect(out);
          source.start(now + (note.at ?? 0));
        }
      } catch {}
    },
  };
}
