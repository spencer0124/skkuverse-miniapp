import { Backend } from '@skkuverse/miniapp';
import { keep } from './best';

/**
 * Where a finished run leaves the page: it keeps the best score, sends the
 * score to the `submit` callable, and returns the best. The app calls the
 * callable for the page, so the page imports no Firebase SDK and holds no
 * credential. The callable decides what a score is worth, never the page.
 */
export async function report(score: number): Promise<number> {
  const top = keep(score);
  await Backend.call('submit', { score });
  return top;
}
