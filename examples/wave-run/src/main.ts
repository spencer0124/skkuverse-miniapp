import { IPHONE_VIEWPORT, type FakeManifest } from '@skkuverse/miniapp/testing';
import manifest from '../public/skkuverse.json';
import { installDemoHost } from '../../shared/demo-host';
import { bootDemo } from './demo';

// The fake host reads the manifest the package ships, and its viewport is an iPhone's, so the header with the close
// button takes its place at the top and the screens keep clear of it.
// WHY: the page does not import `@skkuverse/miniapp/manifest`. Its zod build probes `new Function`, which the game CSP reports as a violation.
bootDemo(installDemoHost({ manifest: manifest as FakeManifest, viewport: IPHONE_VIEWPORT }));
