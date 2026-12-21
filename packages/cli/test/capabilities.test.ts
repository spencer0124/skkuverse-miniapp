import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CAPABILITIES } from '@skkuverse/miniapp/protocol';
import type { Add } from '../src/check.ts';
import { checkCapabilities, domainCapabilities } from '../src/capabilities.ts';
import { parseScript, sdkDomainUses } from '../src/scan.ts';

const domains = (methods: { name: string; grant: string }[], known: string[]) => Object.fromEntries(domainCapabilities(methods, known));

describe('domainCapabilities', () => {
  const real = Object.fromEntries(domainCapabilities());

  it('names each SDK domain after the namespace of its wire methods, and its capability after the registry', () => {
    assert.deepEqual(real, {
      Haptic: ['haptic'],
      Link: ['link'],
      CampusMap: ['map'],
      Miniapp: ['miniapp'],
      Share: ['share'],
      Analytics: ['analytics'],
      Shell: ['shell'],
      Backend: ['backend'],
      Ads: ['ads.rewarded'],
      Leaderboard: ['leaderboard'],
    });
  });

  it('covers every capability, so one added to the registry cannot go unchecked', () => {
    const covered = Object.values(real).flat();
    assert.deepEqual(CAPABILITIES.filter((capability) => !covered.includes(capability)), []);
  });

  it('leaves out a method granted to every page', () => {
    const methods = [
      { name: 'app.ready', grant: 'every-page' },
      { name: 'app.close', grant: 'every-page' },
      { name: 'haptic.impact', grant: 'haptic' },
    ];
    assert.deepEqual(domains(methods, ['haptic', 'shell']), { Haptic: ['haptic'] });
    assert.ok(!('App' in real));
  });

  it('finds a domain the registry gains, and joins the capabilities of a domain with more than one', () => {
    const methods = [
      { name: 'leaderboard.open', grant: 'leaderboard' },
      { name: 'ads.showRewarded', grant: 'ads.rewarded' },
      { name: 'ads.preload', grant: 'ads.rewarded' },
      { name: 'ads.showInterstitial', grant: 'ads.interstitial' },
    ];
    assert.deepEqual(domains(methods, ['leaderboard', 'ads.rewarded', 'ads.interstitial']), {
      Leaderboard: ['leaderboard'],
      Ads: ['ads.rewarded', 'ads.interstitial'],
    });
  });

  it('never names the built-in Map', () => {
    assert.ok(!('Map' in real));
  });

  it('refuses a namespace the SDK names no domain for, rather than guessing one', () => {
    assert.throws(() => domainCapabilities([{ name: 'vendor.ping', grant: 'haptic' }], ['haptic']), /SDK_DOMAINS has no domain for the namespace "vendor"/);
  });
});

describe('checkCapabilities', () => {
  const found = (declared: string[], used: string[]) => {
    const out: [string, string, string][] = [];
    const add: Add = (rule, message, level = 'error') => out.push([rule, level, message]);
    const spot = { line: 4, column: 1 };
    checkCapabilities(declared, [{ file: 'src/a.ts', domains: new Map(used.map((domain) => [domain, spot])) }], add);
    return out;
  };

  it('C1: asks for the capability, once, at the first use', () => {
    assert.deepEqual(found(['haptic'], ['Haptic', 'Share']), [
      ['C1', 'error', 'src/a.ts:4 uses Share, which needs the capability "share"; add it to capabilities in public/skkuverse.json'],
    ]);
  });

  it('C2: warns of a capability nothing uses, naming the domain that would', () => {
    assert.deepEqual(found(['haptic', 'ads.rewarded'], ['Haptic']), [
      ['C2', 'warn', 'capabilities lists "ads.rewarded", and no file under src/ uses Ads; remove it, or the host grants more than the page uses'],
    ]);
  });

  it('is quiet when what is used is what is declared', () => {
    assert.deepEqual(found(['haptic', 'share'], ['Haptic', 'Share']), []);
    assert.deepEqual(found([], []), []);
  });
});

describe('sdkDomainUses', () => {
  const names = new Set(['Haptic', 'Share', 'CampusMap']);
  const uses = (source: string, file = 'x.ts') => [...sdkDomainUses(parseScript(file, source), names).keys()];

  it('counts a domain at its first use, with the line', () => {
    const found = sdkDomainUses(parseScript('x.ts', "import { Haptic } from '@skkuverse/miniapp';\n\nHaptic.impact('light');\nHaptic.impact('heavy');\n"), names);
    assert.deepEqual([...found], [['Haptic', { line: 3, column: 1 }]]);
  });

  it('reports the earliest use in source order, whether a call or a re-export', () => {
    const imports = "import { Share } from '@skkuverse/miniapp';\n";
    const call = sdkDomainUses(parseScript('x.ts', `${imports}Share.open();\nexport { Share };\n`), names);
    assert.deepEqual(call.get('Share'), { line: 2, column: 1 });
    const reexport = sdkDomainUses(parseScript('x.ts', `${imports}export { Share };\n`), names);
    assert.deepEqual(reexport.get('Share'), { line: 2, column: 10 });
  });

  it('counts a domain handed on as a value, in a shorthand property and in JSX', () => {
    const imports = "import { Haptic, Share } from '@skkuverse/miniapp';\n";
    assert.deepEqual(uses(`${imports}useSupported(Haptic);`), ['Haptic']);
    assert.deepEqual(uses(`${imports}const sdk = { Share };`), ['Share']);
    assert.deepEqual(uses(`${imports}const el = <Button onPress={Share.open} />;`, 'x.tsx'), ['Share']);
  });

  it('does not count a name that only looks like a domain', () => {
    const imports = "import { Haptic } from '@skkuverse/miniapp';\n";
    assert.deepEqual(uses(`${imports}const { Haptic: other } = thing;\nthing.Haptic;\n({ Haptic: 1 });`), []);
    assert.deepEqual(uses(`${imports}const el = <Button Haptic="x" />;`, 'x.tsx'), []);
    assert.deepEqual(uses("import { Haptic } from 'another-sdk';\nHaptic.impact();"), []);
    assert.deepEqual(uses("import { Map } from '@skkuverse/miniapp';\nnew Map();"), []);
    assert.deepEqual(uses("const seen = new Map();\nseen.set(1, 2);"), []);
  });

  it('does not count a name a type, a class, an enum or an object literal gives to a member', () => {
    const imports = "import { Share } from '@skkuverse/miniapp';\n";
    const members = [
      'interface Props { Share: boolean }',
      'interface Props { Share(): void }',
      'type Props = { Share: boolean };',
      'enum Kind { Share }',
      'class Page { get Share() { return 1; } set Share(value: number) {} }',
      'const page = { get Share() { return 1; }, Share() {} };',
    ];
    for (const member of members) assert.deepEqual(uses(`${imports}${member}`), [], member);
    assert.deepEqual(uses(`${imports}export type Box<Share> = { value: Share };\nfunction f<Share>(x: Share) { return x; }`), []);
    assert.deepEqual(uses(`${imports}interface Props { Share: boolean }\nShare.open();`), ['Share']);
  });

  it('follows a named re-export but not a blanket one', () => {
    assert.deepEqual(uses("export { Haptic as Buzz } from '@skkuverse/miniapp';"), ['Haptic']);
    assert.deepEqual(uses("export * from '@skkuverse/miniapp';"), []);
    assert.deepEqual(uses("export type { Haptic } from '@skkuverse/miniapp';"), []);
  });
});
