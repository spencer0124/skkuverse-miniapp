const BEST_KEY = 'best';
let kept = 0;

export function best(): number {
  try {
    kept = Math.max(kept, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {
    // A read can fail where the device blocks storage, so `kept` is the best this page has seen.
  }
  return kept;
}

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
