/** Display state only: best seconds survived. The device keeps it, nothing syncs it, and it may vanish. */
const BEST_KEY = 'wave-run:best';
/** The best time of this page's life, for a device that keeps none. */
let kept = 0;

/** The best time this device has kept. */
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
    // Storage is off, so `kept` holds the best time until the page closes.
  }
  return top;
}
