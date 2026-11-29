import type { Finding } from '../rules.ts';
import type { Visit } from '../session.ts';

/**
 * The page tells the app it is up. A host holds every event until it hears `app.ready`, so a game that never sends
 * it gets no pause, resume or back. `visit` is the load of `/` with the host present, and only what the page posted by
 * the end of that load counts: an `app.ready` sent from a click handler comes too late for the events the app holds.
 */
export function judgeP2(visit: Visit | undefined): Finding[] {
  if (visit === undefined || visit.loaded.some((message) => message.method === 'app.ready')) return [];
  return [
    {
      rule: 'P2',
      level: 'error',
      message: `${visit.path} posted no app.ready after it loaded with the host present. Boot through bootGame from @skkuverse/miniapp/game, which sends it once the entry module has run`,
    },
  ];
}
