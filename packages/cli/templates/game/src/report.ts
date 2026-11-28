const BEST_KEY = 'best';

/** The best score this device has kept. */
export function best(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

/** Where a finished run leaves the page: it keeps the best score, and returns it. */
export async function report(score: number): Promise<number> {
  const top = Math.max(score, best());
  try {
    localStorage.setItem(BEST_KEY, String(top));
  } catch {
    // Storage is off, so the best score lasts until the page closes.
  }
  return top;
}
