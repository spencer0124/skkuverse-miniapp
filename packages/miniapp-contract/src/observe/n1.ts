import type { Finding } from '../rules.ts';
import { MAX_CLICKS, type Visit } from '../session.ts';

const normal = (url: string) => {
  try {
    return new URL(url).href;
  } catch {
    return url;
  }
};

export function judgeN1(visits: readonly Visit[], rule: 'N1' | 'N6'): Finding[] {
  const findings: Finding[] = [];
  const reported = new Set<string>();
  for (const visit of visits) {
    const opened = new Set(
      visit.posted.flatMap((p) => (p.kind === 'message' && p.method === 'link.open' && p.parses ? [normal(String((p.params as { url?: unknown }).url))] : [])),
    );
    for (const { url, via, trigger } of visit.departures) {
      if (opened.has(normal(url)) || reported.has(url)) continue;
      reported.add(url);
      findings.push({
        rule,
        level: 'error',
        message: `${trigger} ${via === 'popup' ? 'opened a popup on' : 'navigated to'} ${url} with no link.open for it. Inside the app, leave the page through Link.open() or Link.handleClick()`,
      });
    }
    if (visit.unclicked > 0) {
      findings.push({
        rule,
        level: 'warn',
        message: `${visit.unclicked} controls in ${visit.path} were not clicked, because a visit stops after ${MAX_CLICKS}`,
      });
    }
  }
  return findings;
}
