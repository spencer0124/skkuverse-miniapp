/**
 * T1 to T3: what a page's code may not do, read from its source and from the
 * script it built. Three static checks, taken from the Apps in Toss game
 * review checklist. They read literals, so code that computes what it
 * evaluates, loads or opens is not seen: the CSP the platform writes is what
 * stops that at run time.
 */
import type { Add } from './check.ts';
import { attribute, isForeignModule, leavesOrigin, shorten, withoutHtmlComments } from './markup.ts';
import type { ScriptFacts } from './scan.ts';

/** A file with more findings of one rule than this says how many it left out. */
const PER_RULE_LIMIT = 5;

const FIREBASE = /^(?:firebase|@firebase)(?:\/|$)/;

/** Whether a module specifier is the Firebase SDK, which a `firebase` backend keeps out of the page (B2). */
export const isFirebaseModule = (specifier: string) => FIREBASE.test(specifier);

/** T1 to T3 over the facts of one script. `file` is its path from the package. */
export function checkBundleTrust(file: string, facts: ScriptFacts, add: Add): void {
  const limited = (rule: 'T1' | 'T2' | 'T3', findings: readonly string[]) => {
    for (const message of findings.slice(0, PER_RULE_LIMIT)) add(rule, message);
    if (findings.length > PER_RULE_LIMIT) add(rule, `${file}: ${findings.length - PER_RULE_LIMIT} more like these`);
  };
  limited(
    'T1',
    facts.evals.map(({ what, line, column }) => `${file}:${line}:${column} calls ${what}; the page CSP has no 'unsafe-eval', and code built from a string cannot be reviewed`),
  );
  limited(
    'T2',
    facts.references
      .filter(({ specifier }) => isForeignModule(specifier))
      .map(({ specifier, via, line, column }) => `${file}:${line}:${column} loads code from ${shorten(specifier)} (${via}), which is not this origin; bundle it`),
  );
  limited(
    'T3',
    facts.navigations.map(({ what, line, column }) => `${file}:${line}:${column} ${what}; a page leaves its origin only through Link.open`),
  );
}

/** T3 over one built HTML file: an `<iframe>` whose `src` is off the page's origin. */
export function checkFrames(file: string, source: string, add: Add): void {
  for (const match of withoutHtmlComments(source).matchAll(/<iframe\b([^>]*)>/gi)) {
    const src = attribute(match[1] ?? '', 'src');
    if (src !== undefined && leavesOrigin(src)) add('T3', `${file}: <iframe src="${shorten(src)}"> embeds another origin; a page leaves its origin only through Link.open`);
  }
}
