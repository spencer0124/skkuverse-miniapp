import { expect, it, vi } from 'vitest';
import { best, keep } from '../src/best';

it('keeps the best score of the page when the device keeps none', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  });
  try {
    expect(best()).toBe(0);
    expect(keep(10)).toBe(10);
    expect(keep(2)).toBe(10);
    expect(best()).toBe(10);
    expect(keep(12)).toBe(12);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps the best it read from storage when the storage fails later', () => {
  let blocked = false;
  const stored = new Map([['best', '50']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => {
      if (blocked) throw new Error('blocked');
      return stored.get(key) ?? null;
    },
    setItem: (key: string, value: string) => {
      if (blocked) throw new Error('blocked');
      stored.set(key, value);
    },
  });
  try {
    expect(best()).toBe(50);
    blocked = true;
    expect(keep(10)).toBe(50);
    expect(best()).toBe(50);
  } finally {
    vi.unstubAllGlobals();
  }
});
