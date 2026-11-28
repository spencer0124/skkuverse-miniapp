import { keep } from './best';

/** Where a finished run leaves the page: it keeps the best score, and returns it. */
export async function report(score: number): Promise<number> {
  return keep(score);
}
