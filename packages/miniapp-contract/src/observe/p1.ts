import type { Finding } from '../rules.ts';
import type { Visit } from '../session.ts';

const excerpt = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}...` : text);

/**
 * Every message the page posts is one the app accepts: a notification or request of a method in the registry whose
 * params its guard keeps, or a cancellation. The app drops the rest without a word, so a page that posts one is
 * talking to no one.
 */
export function judgeP1(visits: readonly Visit[]): Finding[] {
  const findings: Finding[] = [];
  const reported = new Set<string>();
  for (const { path, posted } of visits) {
    for (const message of posted) {
      if (message.parses) continue;
      const what =
        message.method === '?'
          ? `posted a message the app cannot read: ${excerpt(String(message.params))}`
          : `posted ${message.method}, which the app refuses: the method is not in the registry, or its params fail the method's guard`;
      if (reported.has(what)) continue;
      reported.add(what);
      findings.push({ rule: 'P1', level: 'error', message: `${path} ${what}. Send through the SDK, which builds only the messages the registry lists` });
    }
  }
  return findings;
}
