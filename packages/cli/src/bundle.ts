import type { Add } from './check.ts';
import { attribute, blankHtmlComments, isForeignModule, leavesOrigin, shorten } from './markup.ts';
import type { ScriptFacts } from './scan.ts';

const PER_RULE_LIMIT = 5;

const FIREBASE = /^(?:firebase|@firebase)(?:\/|$)/;

export const isFirebaseModule = (specifier: string) => FIREBASE.test(specifier);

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
    facts.foreignNavigations.map(({ what, line, column }) => `${file}:${line}:${column} ${what}; a page leaves its origin only through Link.open`),
  );
}

export function checkFrames(file: string, source: string, add: Add): void {
  for (const match of blankHtmlComments(source).matchAll(/<iframe\b([^>]*)>/gi)) {
    const src = attribute(match[1] ?? '', 'src');
    if (src !== undefined && leavesOrigin(src)) add('T3', `${file}: <iframe src="${shorten(src)}"> embeds another origin; a page leaves its origin only through Link.open`);
  }
}
