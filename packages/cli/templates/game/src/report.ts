import { keep } from './best';

/** Where a finished run leaves the page: it keeps the best score. */
export async function report(score: number): Promise<void> {
  keep(score);
}
