import type { Finding } from '../rules.ts';
import type { Visit } from '../session.ts';

export function judgeP2(root: Visit): Finding[] {
  if (root.postedByLoad.some((message) => message.kind === 'message' && message.method === 'app.ready')) return [];
  return [
    {
      rule: 'P2',
      level: 'error',
      message: `${root.path} posted no app.ready after it loaded with the host present. Boot through bootGame from @skkuverse/miniapp/game, which sends it once the entry module has run`,
    },
  ];
}
