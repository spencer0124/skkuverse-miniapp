const BEST_KEY = 'wave-run:best';
let kept = 0;

export function best(): number {
  try {
    kept = Math.max(kept, Number(localStorage.getItem(BEST_KEY)) || 0);
  } catch {}
  return kept;
}

export function keep(score: number): number {
  const top = Math.max(score, best());
  kept = top;
  try {
    localStorage.setItem(BEST_KEY, String(top));
  } catch {}
  return top;
}
