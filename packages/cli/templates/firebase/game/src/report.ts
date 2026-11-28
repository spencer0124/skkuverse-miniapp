import { Backend } from '@skkuverse/miniapp';

const BEST_KEY = 'best';

/** The best score this device has kept. */
export function best(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Where a finished run leaves the page: it keeps the best score, sends the
 * score to the `submit` callable, and returns the best. The app calls the
 * callable for the page, so the page imports no Firebase SDK and holds no
 * credential. The callable decides what a score is worth, never the page.
 */
export async function report(score: number): Promise<number> {
  const top = Math.max(score, best());
  try {
    localStorage.setItem(BEST_KEY, String(top));
  } catch {
    // Storage is off, so the best score lasts until the page closes.
  }
  await Backend.call('submit', { score });
  return top;
}
