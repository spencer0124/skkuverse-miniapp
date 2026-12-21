import { Backend } from '@skkuverse/miniapp';
import { keep } from './best';

export async function report(score: number): Promise<void> {
  keep(score);
  await Backend.call('submit', { score });
}
