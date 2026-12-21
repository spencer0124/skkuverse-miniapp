import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { checkApp, compareVersions, MAX_FILE_BYTES, MAX_FILES, type CheckTarget, type RuleId } from '../src/check.ts';
import { toJson } from '../src/report.ts';
import { gameManifest, GAME_HTML, gamePackage, SHELL_HTML, shellManifest, shellPackage } from './fixture.ts';

const scratch = mkdtempSync(join(tmpdir(), 'miniapp-cli-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

function rules(target: CheckTarget, level: 'error' | 'warn' = 'error'): RuleId[] {
  return checkApp(target)
    .filter((f) => f.level === level)
    .map((f) => f.rule);
}

const target = (id: string, files?: Record<string, string | null>, config: CheckTarget['config'] = { project: `miniapp-${id}` }, manifest?: object) =>
  ({ id, dir: shellPackage(scratch, id, files, manifest), config }) satisfies CheckTarget;

describe('checkApp', () => {
  it('passes a conforming shell package', () => {
    assert.deepEqual(checkApp(target('good')), []);
  });

  it('R1: rejects a malformed id', () => {
    assert.ok(rules(target('Bad_Id')).includes('R1'));
  });

  it('R2: the root id must match', () => {
    assert.deepEqual(rules(target('a', { 'src/main.tsx': '<MiniappRoot id="b" browser="block">' })), ['R2']);
  });

  it('R3: browser must be explicit', () => {
    assert.deepEqual(rules(target('a', { 'src/main.tsx': '<MiniappRoot id="a" dev={true}>' })), ['R3']);
  });

  it('R2, R3: a root in a comment is not the root the page renders', () => {
    const decoy = '// <MiniappRoot id="a" browser="block">\n/* <MiniappRoot id="a" browser="allow"> */\n';
    assert.deepEqual(rules(target('a', { 'src/main.tsx': `${decoy}<MiniappRoot id="b">` })), ['R2', 'R3']);
    assert.deepEqual(rules(target('a', { 'src/main.tsx': decoy })), ['R2']);
  });

  it('R2, R3: read every prop of <MiniappRoot>, past a > inside an expression or a string', () => {
    const page = '<MiniappRoot onError={() => undefined} dev={1 > 0} title="a > b" id="a" browser="block">';
    assert.deepEqual(rules(target('a', { 'src/main.tsx': page })), []);
  });

  it('R2: a spread on <MiniappRoot> fails, since it could replace the literal id', () => {
    assert.deepEqual(rules(target('a', { 'src/main.tsx': '<MiniappRoot id="a" browser="block" {...props}>' })), ['R2']);
  });

  it('R2, R3: every <MiniappRoot> tag is held to them, not only the first', () => {
    const page = `const sample = '<MiniappRoot id="a" browser="block">';\n<MiniappRoot id="b" browser="block">`;
    assert.deepEqual(rules(target('a', { 'src/main.tsx': page })), ['R2']);
  });

  it('R2, R3: bind a shell page only, since a game has no <MiniappRoot>', () => {
    assert.deepEqual(checkApp({ id: 'a', dir: gamePackage(scratch, 'a'), config: 'unregistered' }), []);
  });

  it('R4: a host exception warns, and needs a reason', () => {
    assert.deepEqual(rules(target('a', {}, { project: 'miniapp-a', host: 'x.example', hostReason: 'legacy' }), 'warn'), ['R4']);
    assert.deepEqual(rules(target('a', {}, { project: 'miniapp-a', host: 'x.example' })), ['R4']);
  });

  it('R4: the Pages project starts with the prefix of the presentation', () => {
    const wrong = checkApp(target('a', {}, { project: 'game-a' }));
    assert.deepEqual(wrong.map((f) => [f.rule, f.level]), [['R4', 'error']]);
    assert.match(wrong[0]!.message, /Pages project of a shell page starts with "miniapp-"/);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a'), config: { project: 'miniapp-a' } }), ['R4']);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a'), config: { project: 'game-a' } }), []);
  });

  it('S1: required files', () => {
    assert.deepEqual(rules(target('a', { 'README.md': null })), ['S1']);
    assert.deepEqual(rules(target('a', { 'public/skkuverse.json': null })), ['S1']);
  });

  it('S1: the entry is the one the presentation boots from', () => {
    assert.deepEqual(rules(target('a', { 'src/main.tsx': null })), ['S1']);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'src/main.ts': null }), config: 'unregistered' }), ['S1', 'G2']);
  });

  it('S2: a shell page depends on React, and a game does not have to', () => {
    const noReact = JSON.stringify({
      scripts: { dev: 'vite', build: 'vite build', typecheck: 'tsc --noEmit' },
      dependencies: { '@skkuverse/miniapp': '^0.5.0', 'react-dom': '^19' },
      devDependencies: { vite: '^6', typescript: '^5' },
    });
    assert.deepEqual(rules(target('a', { 'package.json': noReact })), ['S2']);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'package.json': noReact }), config: 'unregistered' }), []);
  });

  it('S3: required scripts', () => {
    const pkg = JSON.stringify({
      scripts: { dev: 'vite', build: 'vite build' },
      dependencies: { '@skkuverse/miniapp': '^0.5.0', react: '^19', 'react-dom': '^19' },
      devDependencies: { vite: '^6', typescript: '^5' },
    });
    assert.deepEqual(rules(target('a', { 'package.json': pkg })), ['S3']);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'package.json': pkg }), config: 'unregistered' }), ['S3']);
  });

  it('S4: reads the installed SDK, not the range', () => {
    const old = JSON.stringify({ version: '0.4.2' });
    assert.deepEqual(rules(target('a', { 'node_modules/@skkuverse/miniapp/package.json': old })), ['S4']);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'node_modules/@skkuverse/miniapp/package.json': old }), config: 'unregistered' }), ['S4']);
  });

  it('O1: needs a build, and the built manifest', () => {
    const noDist = { 'dist/index.html': null, 'dist/skkuverse.json': null, 'dist/assets/index-AbCd1234.js': null, 'dist/assets/WantedSans-Bold-DOtFq8Zv.otf': null };
    assert.ok(rules(target('a', noDist)).includes('O1'));
    assert.deepEqual(rules(target('a', { 'dist/skkuverse.json': null })), ['O1']);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'dist/skkuverse.json': null }), config: 'unregistered' }), ['O1']);
  });

  it('O2: platform files and 404 pages', () => {
    assert.deepEqual(rules(target('a', { 'dist/_headers': '' })), ['O2']);
    assert.deepEqual(rules(target('a', { 'dist/_worker.js/index.js': '' })), ['O2']);
    assert.deepEqual(rules(target('a', { 'dist/docs/404.html': '' })), ['O2']);
  });

  it('O3: unhashed assets', () => {
    assert.deepEqual(rules(target('a', { 'dist/assets/logo.png': '' })), ['O3']);
  });

  describe('O4: the build stays within the Pages limits', () => {
    const withData = (fill: (data: string) => void) => {
      const t = target('a');
      const data = join(t.dir, 'dist', 'data');
      mkdirSync(data);
      fill(data);
      return t;
    };

    it('fails a file over the size limit, and passes one at it', () => {
      const sized = (bytes: number) =>
        withData((data) => {
          writeFileSync(join(data, 'big.bin'), '');
          truncateSync(join(data, 'big.bin'), bytes);
        });
      assert.deepEqual(rules(sized(MAX_FILE_BYTES)), []);
      const over = checkApp(sized(MAX_FILE_BYTES + 1));
      assert.deepEqual(over.map((f) => f.rule), ['O4']);
      assert.match(over[0]!.message, /dist\/data\/big\.bin/);
    });

    it('fails a build with more files than the limit', () => {
      const crowded = withData((data) => {
        for (let n = 0; n <= MAX_FILES; n++) writeFileSync(join(data, String(n)), '');
      });
      assert.deepEqual(rules(crowded), ['O4']);
    });
  });

  it('H1: viewport-fit, lang, scripts and handlers', () => {
    const noFit = SHELL_HTML.replace(', viewport-fit=cover', '');
    assert.deepEqual(rules(target('a', { 'dist/index.html': noFit })), ['H1']);
    const inline = SHELL_HTML.replace('</head>', '<script>alert(1)</script></head>');
    assert.deepEqual(rules(target('a', { 'dist/index.html': inline })), ['H1']);
    const remote = SHELL_HTML.replace('</head>', '<script src="https://cdn.example/x.js"></script></head>');
    assert.deepEqual(rules(target('a', { 'dist/index.html': remote })), ['H1']);
    const handler = SHELL_HTML.replace('<body>', '<body onload="go()">');
    assert.deepEqual(rules(target('a', { 'dist/index.html': handler })), ['H1']);
    const data = SHELL_HTML.replace('</head>', '<script type="application/ld+json">{}</script></head>');
    assert.deepEqual(rules(target('a', { 'dist/index.html': data })), []);
  });

  it('H1: an inline import map is an inline script, which the CSP blocks', () => {
    const importMap = SHELL_HTML.replace('</head>', '<script type="importmap">{"imports":{"x":"/x.js"}}</script></head>');
    assert.deepEqual(rules(target('a', { 'dist/index.html': importMap })), ['H1']);
  });

  it('H1: ends a script at an end tag with attributes, as a browser does', () => {
    const remote = SHELL_HTML.replace('</head>', '<script src="https://cdn.example/x.js"></script foo></head>');
    assert.deepEqual(rules(target('a', { 'dist/index.html': remote })), ['H1']);
  });
});

describe('M1: the manifest parses strictly', () => {
  const m = (manifest: object, files?: Record<string, string | null>) => target('a', files, undefined, manifest);
  const problems = (t: CheckTarget) => checkApp(t).filter((f) => f.rule === 'M1').map((f) => f.message);

  it('passes the manifest of each presentation', () => {
    assert.deepEqual(rules(m(shellManifest('a'))), []);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a'), config: 'unregistered' }), []);
  });

  it('reports each problem with its path in the manifest', () => {
    const found = problems(m({ ...shellManifest('a'), capabilities: ['haptic', 'hapitc'], shel: {} }));
    assert.ok(found.some((message) => message.includes('public/skkuverse.json: shel: is not a known key')), found.join('\n'));
    assert.ok(found.some((message) => message.startsWith('public/skkuverse.json: capabilities[1]: ')), found.join('\n'));
    assert.deepEqual(rules(m({ ...shellManifest('a'), shell: { bar: 'side', header: 'opaque', statusBar: 'dark', background: '#FFFFFF' } })), ['M1']);
  });

  it('fails a manifest of the old shape, which held only a shell block', () => {
    const old = { shell: { bar: 'top', header: 'opaque', statusBar: 'dark', background: '#FFFFFF' } };
    assert.ok(rules(m(old)).includes('M1'));
  });

  it('fails a presentation that carries the other presentation\'s block, and a backend that does not match its capability', () => {
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', {}, { ...gameManifest('a'), shell: shellManifest('a').shell }), config: 'unregistered' }), ['M1']);
    assert.deepEqual(rules(m({ ...shellManifest('a'), backend: { kind: 'firebase', functions: ['submit'] } })), ['M1']);
  });

  it('reports a manifest it cannot read', () => {
    const unreadable = target('a', { 'public/skkuverse.json': null, 'public/skkuverse.json/x': '' });
    const found = checkApp(unreadable).filter((f) => f.rule === 'M1').map((f) => f.message);
    assert.equal(found.length, 1);
    assert.match(found[0]!, /^public\/skkuverse\.json cannot be read: /);
  });

  it('fails text that is not JSON, and a file over the registry cap', () => {
    const notJson = target('a', { 'public/skkuverse.json': '{', 'dist/skkuverse.json': '{' });
    assert.deepEqual(problems(notJson).length, 1);
    assert.match(problems(notJson)[0]!, /not valid JSON/);
    const big = JSON.stringify({ ...shellManifest('a'), $schema: 'x'.repeat(17 * 1024) });
    assert.match(problems(target('a', { 'public/skkuverse.json': big, 'dist/skkuverse.json': big }))[0]!, /reads at most 16384/);
  });

  it('fails an id other than the package id', () => {
    const found = problems(m(shellManifest('b')));
    assert.deepEqual(found, ['public/skkuverse.json: id "b" must be the package id "a"']);
  });

  it('fails a built manifest that is not the one in public/', () => {
    const stale = JSON.stringify({ ...shellManifest('a'), capabilities: ['haptic'] });
    const found = checkApp(target('a', { 'dist/skkuverse.json': stale }));
    assert.deepEqual(found.map((f) => [f.rule, f.message]), [['M1', 'dist/skkuverse.json differs from public/skkuverse.json; build again']]);
  });

  it('holds back the rules that follow from the presentation until the manifest parses', () => {
    const broken = target('a', { 'src/main.tsx': '<MiniappRoot id="b">' }, { project: 'game-a' }, { id: 'a' });
    const found = rules(broken);
    assert.ok(found.includes('M1'));
    assert.ok(!found.includes('R2') && !found.includes('R4'), found.join());
  });
});

describe('B1: a pages backend keeps its functions/', () => {
  const pages = { ...shellManifest('a'), backend: { kind: 'pages' } };

  it('needs functions/ and wrangler.toml when the manifest says pages', () => {
    assert.deepEqual(rules(target('a', { 'functions/api/x.ts': '', 'wrangler.toml': '' }, undefined, pages)), []);
    assert.deepEqual(rules(target('a', { 'wrangler.toml': '' }, undefined, pages)), ['B1']);
    assert.deepEqual(rules(target('a', { 'functions/api/x.ts': '' }, undefined, pages)), ['B1']);
  });

  it('refuses functions/ when the manifest says another backend', () => {
    const found = checkApp(target('a', { 'functions/api/x.ts': '' }));
    assert.deepEqual(found.map((f) => f.rule), ['B1']);
    assert.match(found[0]!.message, /backend\.kind "none"; declare "pages"/);
  });

  it('holds a game to it too, since a game may have a backend', () => {
    const game = { ...gameManifest('a'), backend: { kind: 'pages' } };
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'functions/api/x.ts': '', 'wrangler.toml': '' }, game), config: 'unregistered' }), []);
    assert.deepEqual(rules({ id: 'a', dir: gamePackage(scratch, 'a', { 'functions/api/x.ts': '' }), config: 'unregistered' }), ['B1']);
  });
});

describe('C1, C2: the capabilities a page needs are the ones it declares', () => {
  const share = "import { Share } from '@skkuverse/miniapp';\nexport const send = () => Share.open({ url: 'https://example.com' });\n";
  const withShare = (capabilities: string[], source = share) =>
    target('a', { 'src/share.ts': source }, undefined, shellManifest('a', { capabilities }));

  it('C1: a domain the source calls needs its capability in the manifest', () => {
    const found = checkApp(withShare([]));
    assert.deepEqual(found.map((f) => [f.rule, f.level]), [['C1', 'error']]);
    assert.match(found[0]!.message, /^src\/share\.ts:2 uses Share, which needs the capability "share"/);
    assert.deepEqual(checkApp(withShare(['share'])), []);
  });

  it('C1: maps a domain to its capability through the registry, whatever the names', () => {
    const uses = (domain: string) => `import { ${domain} } from '@skkuverse/miniapp';\nvoid ${domain};\n`;
    const need = (domain: string) => checkApp(target('a', { 'src/x.ts': uses(domain) }, undefined, shellManifest('a'))).map((f) => f.message.match(/capability "([^"]+)"/)?.[1]);
    assert.deepEqual(need('Haptic'), ['haptic']);
    assert.deepEqual(need('Ads'), ['ads.rewarded']);
    assert.deepEqual(need('Backend'), ['backend']);
    assert.deepEqual(need('Leaderboard'), ['leaderboard']);
    assert.deepEqual(need('CampusMap'), ['map']);
  });

  it('C1: Leaderboard.open() needs the leaderboard capability', () => {
    const open = "import { Leaderboard } from '@skkuverse/miniapp';\nexport const show = () => Leaderboard.open();\n";
    const found = checkApp(withShare([], open));
    assert.deepEqual(found.map((f) => [f.rule, f.level]), [['C1', 'error']]);
    assert.match(found[0]!.message, /^src\/share\.ts:2 uses Leaderboard, which needs the capability "leaderboard"/);
    assert.deepEqual(rules(withShare(['leaderboard'], open)), []);
  });

  it('C1: leaves the host handshake and a page\'s own Map alone', () => {
    const page = "import { App } from '@skkuverse/miniapp';\nconst seen = new Map<string, number>();\nvoid App.ready();\nvoid seen;\n";
    assert.deepEqual(checkApp(target('a', { 'src/x.ts': page }, undefined, shellManifest('a'))), []);
  });

  it('C1: sees the domain through an alias, a namespace import and a re-export', () => {
    const cases = [
      "import { Share as S } from '@skkuverse/miniapp';\nS.open({ url: 'https://example.com' });\n",
      "import * as sdk from '@skkuverse/miniapp';\nsdk.Share.open({ url: 'https://example.com' });\n",
      "import * as sdk from '@skkuverse/miniapp';\nsdk['Share'].open({ url: 'https://example.com' });\n",
      "export { Share } from '@skkuverse/miniapp';\n",
      "import { Share } from '@skkuverse/miniapp';\nexport { Share };\n",
      "import { Share } from '@skkuverse/miniapp';\nexport { Share as Other };\n",
    ];
    for (const source of cases) assert.deepEqual(rules(withShare([], source)), ['C1'], source);
  });

  it('C1: ignores an import nothing calls, a type, a comment and another module\'s Share', () => {
    const cases = [
      "import { Share } from '@skkuverse/miniapp';\n",
      "import { type Share } from '@skkuverse/miniapp';\nlet s: Share;\n",
      "import type { Share } from '@skkuverse/miniapp';\n",
      "// Share.open() is how a page shares\nexport {};\n",
      "import { Share } from '@skkuverse/miniapp';\nexport type { Share };\n",
      "import { Share } from '@skkuverse/miniapp';\nexport { type Share };\n",
      "import { Share } from './share';\nShare.open();\n",
      "import { Share } from '@skkuverse/miniapp';\nconst value = 1;\nexport { value as Share };\n",
      "import { Share } from '@skkuverse/miniapp';\nexport { Share as Other } from './other';\n",
      "const handler = { Share: 1 };\nobject.Share = handler;\n",
    ];
    for (const source of cases) assert.deepEqual(checkApp(withShare([], source)), [], source);
  });

  it('C1: reads the page, never a test or a declaration', () => {
    const files = { 'src/share.test.ts': share, 'src/__tests__/x.ts': share, 'src/global.d.ts': share };
    assert.deepEqual(checkApp(target('a', files, undefined, shellManifest('a'))), []);
  });

  it('C2: a declared capability that no source uses is a warning', () => {
    const found = checkApp(withShare(['share', 'haptic']));
    assert.deepEqual(found.map((f) => [f.rule, f.level]), [['C2', 'warn']]);
    assert.match(found[0]!.message, /capabilities lists "haptic", and no file under src\/ uses Haptic/);
    assert.deepEqual(rules(withShare(['share', 'haptic'])), []);
  });

  it('C1, C2: a package with no src/ states every declared capability unused', () => {
    const t = target('a', { 'src/main.tsx': null }, undefined, shellManifest('a', { capabilities: ['haptic'] }));
    assert.deepEqual(rules(t), ['S1']);
    assert.deepEqual(checkApp(t).filter((f) => f.level === 'warn').map((f) => f.rule), ['C2']);
    assert.match(checkApp(t).find((f) => f.rule === 'C2')!.message, /capabilities lists "haptic"/);
  });
});

describe('B2: a firebase backend keeps the Firebase SDK out of the page', () => {
  const firebase = { ...gameManifest('a'), capabilities: ['backend'], backend: { kind: 'firebase', functions: ['submit'] } };
  const uses = "import { Backend } from '@skkuverse/miniapp';\nvoid Backend.call('submit', {});\n";
  const game = (files: Record<string, string | null>, manifest: object = firebase) =>
    ({ id: 'a', dir: gamePackage(scratch, 'a', { 'src/backend.ts': uses, ...files }, manifest), config: 'unregistered' }) satisfies CheckTarget;

  it('passes a page that calls the backend through the host', () => {
    assert.deepEqual(checkApp(game({})), []);
  });

  it('fails an import of firebase or one of its entries, in any form', () => {
    const cases = [
      "import { initializeApp } from 'firebase/app';\n",
      "import 'firebase/auth';\n",
      "import firebase from 'firebase';\n",
      "import { getFunctions } from '@firebase/functions';\n",
      "export * from 'firebase/functions';\n",
      "const app = await import('firebase/app');\n",
      "const app = require('firebase/app');\n",
      "import type { FirebaseApp } from 'firebase/app';\n",
    ];
    for (const source of cases) {
      const found = checkApp(game({ 'src/firebase.ts': source }));
      assert.deepEqual(found.map((f) => f.rule), ['B2'], source);
      assert.match(found[0]!.message, /^src\/firebase\.ts:1 imports /);
    }
  });

  it('fails the Firebase SDK in a shell page as well', () => {
    const shell = target('a', { 'src/f.ts': "import 'firebase/app';\n", 'src/backend.ts': uses }, undefined, shellManifest('a', { capabilities: ['backend'], backend: { kind: 'firebase', functions: ['submit'] } }));
    assert.deepEqual(rules(shell), ['B2']);
  });

  it('is for a firebase backend only, and names no package that merely starts with firebase', () => {
    assert.deepEqual(rules(game({ 'src/backend.ts': null, 'src/f.ts': "import 'firebase/app';\n" }, gameManifest('a'))), []);
    assert.deepEqual(checkApp(game({ 'src/f.ts': "import 'firebase-tools';\nimport 'firebasex/app';\n" })), []);
  });
});

describe('T1 to T3: what a page may not do', () => {
  const page = (source: string, extra: Record<string, string | null> = {}) => target('a', { 'src/x.ts': source, ...extra });
  const found = (source: string, extra?: Record<string, string | null>) => checkApp(page(source, extra)).map((f) => f.rule);

  it('passes a page that does none of it', () => {
    assert.deepEqual(found("export const x = () => fetch('/data.json');\nconst here = new URL('/a', location.href);\n"), []);
  });

  it('T1: fails eval and new Function, in every spelling it reads', () => {
    const cases = [
      "eval('1');",
      "window.eval('1');",
      "(0, eval)('1');",
      "(eval)('1');",
      "((window.eval))('1');",
      "new Function('return 1');",
      "Function('return 1')();",
      "globalThis.Function('a', 'return a');",
      "setTimeout('tick()', 10);",
      "window.setInterval(`tick()`, 10);",
    ];
    for (const source of cases) assert.deepEqual(found(source), ['T1'], source);
    assert.match(checkApp(page('\n\neval("1");')).map((f) => f.message)[0]!, /^src\/x\.ts:3:1 calls eval\(\)/);
  });

  it('T1: leaves a function passed to a timer, a method called eval and the global-object lookup', () => {
    const cases = ["setTimeout(() => tick(), 10);", "setTimeout(tick, 10);", "engine.eval('1');", "const global = Function('return this')();", "const g = new Function('return this')();", 'class Function2 {}\nnew Function2();'];
    for (const source of cases) assert.deepEqual(found(source), [], source);
  });

  it('T1: reads the built script as well as the source', () => {
    const built = checkApp(target('a', { 'dist/assets/index-AbCd1234.js': 'var a=Function("return 1")();' }));
    assert.deepEqual(built.map((f) => f.rule), ['T1']);
    assert.match(built[0]!.message, /^dist\/assets\/index-AbCd1234\.js:1:7 calls Function\(\)/);
  });

  it('T2: fails code loaded from another origin', () => {
    const cases = [
      "import('https://cdn.example/x.js');",
      "import('//cdn.example/x.js');",
      "import('data:text/javascript,export default 1');",
      "import x from 'https://esm.sh/x';",
      "export * from 'http://cdn.example/x.js';",
      "importScripts('https://cdn.example/x.js');",
      "importScripts('/local.js', 'https://cdn.example/x.js');",
    ];
    for (const source of cases) assert.deepEqual(found(source), ['T2'], source);
  });

  it('T2: passes the chunks the build writes, a package and a computed specifier', () => {
    const cases = [
      "import('./chunk.js');",
      "import('/assets/chunk-AbCd1234.js');",
      "import x from 'react';",
      "import(`./pages/${name}.js`);",
      'import(url);',
      "import register from 'virtual:pwa-register';",
      "import { readFileSync } from 'node:fs';",
    ];
    for (const source of cases) assert.deepEqual(found(source), [], source);
    assert.deepEqual(rules(target('a', { 'dist/assets/chunk-EfGh5678.js': 'import("./index-AbCd1234.js");' })), []);
    assert.deepEqual(rules(target('a', { 'dist/assets/chunk-EfGh5678.js': 'import("https://cdn.example/x.js");' })), ['T2']);
  });

  it('T3: fails a navigation or a frame that names another origin', () => {
    const cases = [
      "location.href = 'https://example.com';",
      "window.location = 'https://example.com';",
      "window.top.location.href = '//example.com';",
      "document.location = 'https://example.com';",
      "location.assign('https://example.com');",
      "window.location.replace('https://example.com');",
      "window.open('https://example.com');",
      "const f = <iframe src=\"https://example.com\" />;",
      "const f = <iframe src={'https://example.com'} />;",
      "const f = jsx('iframe', { src: 'https://example.com' });",
      "const f = React.createElement('iframe', { 'src': 'https://example.com' });",
    ];
    for (const source of cases) assert.deepEqual(rules(target('a', { 'src/x.tsx': source })), ['T3'], source);
  });

  it('T3: passes a path on the origin, a computed target and Link.open', () => {
    const cases = [
      "location.href = '/next';",
      "location.assign('#top');",
      "location.href = url;",
      "window.open(url);",
      "const a = <iframe src=\"/embed.html\" />;",
      "const f = jsx('iframe', { src: url });",
      "const f = jsx('iframe', { src: 'about:blank' });",
      "Link.open({ url: 'https://example.com' });",
      "const o = { location: 'https://example.com' };",
      "place.location = 'https://example.com';",
    ];
    for (const source of cases) assert.deepEqual(rules(target('a', { 'src/x.tsx': source })), [], source);
  });

  it('T3: fails an <iframe> in a built page that embeds another origin', () => {
    const html = SHELL_HTML.replace('<body>', '<body><iframe src="https://example.com/embed"></iframe>');
    assert.deepEqual(rules(target('a', { 'dist/index.html': html })), ['T3']);
    assert.deepEqual(rules(target('a', { 'dist/index.html': SHELL_HTML.replace('<body>', '<body><iframe src="/embed.html"></iframe>') })), []);
    assert.deepEqual(rules(target('a', { 'dist/index.html': SHELL_HTML.replace('<body>', '<!-- <iframe src="https://example.com"> --><body>') })), []);
    assert.deepEqual(rules(target('a', { 'dist/index.html': SHELL_HTML.replace('<body>', '<body><iframe src="about:blank"></iframe>') })), []);
  });

  it('says how many findings it left out of a file', () => {
    const flood = Array.from({ length: 8 }, () => 'eval("1");').join('\n');
    const messages = checkApp(page(flood)).map((f) => f.message);
    assert.equal(messages.length, 6);
    assert.equal(messages.at(-1), 'src/x.ts: 3 more like these');
  });

  it('reads a package whose manifest does not parse', () => {
    const found = rules(target('a', { 'src/x.ts': 'eval("1");', 'public/skkuverse.json': '{}', 'dist/skkuverse.json': '{}' }));
    assert.deepEqual(found.filter((rule) => rule !== 'M1'), ['T1']);
    assert.ok(found.includes('M1'));
  });
});

describe('a game is held to the game rules, and a shell page is not', () => {
  it('passes a game page that no shell rule would', () => {
    assert.deepEqual(checkApp({ id: 'a', dir: gamePackage(scratch, 'a'), config: { project: 'game-a' } }), []);
  });

  it('G2 and G5 name the game, never a shell page', () => {
    const shell = target('a', { 'src/x.ts': 'window.ReactNativeWebView.postMessage("x");', 'dist/index.html': SHELL_HTML.replace('<body>', '<body style="margin:0">') });
    assert.deepEqual(rules(shell), []);
    const game = { id: 'a', dir: gamePackage(scratch, 'a', { 'dist/index.html': GAME_HTML.replace('<canvas', '<canvas style="x"') }), config: 'unregistered' } satisfies CheckTarget;
    assert.deepEqual(rules(game), ['G5']);
  });
});

describe('compareVersions', () => {
  it('orders plain and prerelease versions', () => {
    assert.equal(compareVersions('0.3.0', '0.3.0'), 0);
    assert.equal(compareVersions('0.2.9', '0.3.0'), -1);
    assert.equal(compareVersions('0.10.0', '0.3.0'), 1);
    assert.equal(compareVersions('0.3.0-beta.1', '0.3.0'), -1);
  });
});

describe('toJson', () => {
  it('names the package, the rule, the level, the message and the spec heading of a finding', () => {
    const dropReact = JSON.stringify({
      scripts: { dev: 'vite', build: 'vite build', typecheck: 'tsc --noEmit' },
      dependencies: { '@skkuverse/miniapp': '^0.5.0', 'react-dom': '^19' },
      devDependencies: { vite: '^6', typescript: '^5' },
    });
    assert.deepEqual(toJson({ id: 'club', findings: checkApp(target('club', { 'package.json': dropReact })) }), [
      {
        id: 'club',
        rule: 'S2',
        level: 'error',
        message: 'package.json does not depend on react',
        spec: 'docs/reference/miniapp-spec.md#package',
      },
    ]);
  });

  it('links each new rule to the heading that defines it', () => {
    const spec = (rule: RuleId) => toJson({ id: 'a', findings: [{ rule, level: 'error', message: '' }] })[0]!.spec;
    assert.equal(spec('C1'), 'docs/reference/miniapp-spec.md#capabilities');
    assert.equal(spec('T1'), 'docs/reference/miniapp-spec.md#bundle-trust');
    assert.equal(spec('B2'), 'docs/reference/miniapp-spec.md#backend');
  });

  it('keeps a warning a warning, so a host exception reads as allowed', () => {
    const findings = checkApp(target('a', {}, { project: 'miniapp-a', host: 'x.example', hostReason: 'legacy' }));
    assert.deepEqual(
      toJson({ id: 'a', findings }).map((f) => [f.rule, f.level, f.spec]),
      [['R4', 'warn', 'docs/reference/miniapp-spec.md#identity']],
    );
  });

  it('is empty for a package that passes', () => {
    assert.deepEqual(toJson({ id: 'good', findings: checkApp(target('good')) }), []);
  });
});
