import { Backend } from '@skkuverse/miniapp';
import { keep } from './best';

/**
 * Where a finished run leaves the page: it keeps the best score and sends the
 * score to the `submit` callable. The app calls the callable for the page, so
 * the page imports no Firebase SDK and holds no credential. The callable decides
 * what a score is worth, never the page.
 */
export async function report(score: number): Promise<void> {
  keep(score);
  await Backend.call('submit', { score });
}
