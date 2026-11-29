const BEST_KEY = 'best';
/** The best score of this page's life, for a device that keeps none. */
let kept = 0;

/** The best score this device has kept. */
export function best(): number {
  try {
    kept = Math.max(kept, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    // Storage is off, so `kept` is the best this page has seen.
  }
  return kept;
}

/** Keeps `score` if it beats the best, and returns the best. */
export function keep(score: number): number {
  const top = Math.max(score, best());
  kept = top;
  try {
    localStorage.setItem(BEST_KEY, String(top));
  } catch {
    // Storage is off, so `kept` holds the best score until the page closes.
  }
  return top;
}
