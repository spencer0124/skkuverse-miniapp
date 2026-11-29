/** Display state only (spec L1): `localStorage` is local to one device and may vanish, so the page never depends on it. */
const BEST_KEY = 'best';
/** The best score of this page's life, for when the read or the write fails. */
let kept = 0;

/** The best score this device has kept. */
export function best(): number {
  try {
    kept = Math.max(kept, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    // A read can fail where the device blocks storage, so `kept` is the best this page has seen.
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
    // A write can fail where the device blocks storage or is full, so `kept` holds the best score until the page closes.
  }
  return top;
}
