import type { Finding } from '../rules.ts';
import type { Visit } from '../session.ts';

const excerpt = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}...` : text);

export function judgeP1(visits: readonly Visit[]): Finding[] {
  const findings: Finding[] = [];
  const reported = new Set<string>();
  for (const { path, posted } of visits) {
    for (const message of posted) {
      if (message.kind === 'message' && message.parses) continue;
      const what =
        message.kind === 'unreadable'
          ? `posted a message the app cannot read: ${excerpt(message.text)}`
          : `posted ${message.method}, which the app refuses: the method is not in the registry, or its params fail the method's guard`;
      if (reported.has(what)) continue;
      reported.add(what);
      findings.push({ rule: 'P1', level: 'error', message: `${path} ${what}. Send through the SDK, which builds only the messages the registry lists` });
    }
  }
  return findings;
}
