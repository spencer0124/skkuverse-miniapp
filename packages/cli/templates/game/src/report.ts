import { keep } from './best';

export async function report(score: number): Promise<void> {
  keep(score);
}
