import { IPHONE_VIEWPORT, type FakeManifest } from '@skkuverse/miniapp/testing';
import manifest from '../public/skkuverse.json';
import { installDemoHost } from '../../shared/demo-host';
import { bootDemo } from './demo';

bootDemo(installDemoHost({ manifest: manifest as FakeManifest, viewport: IPHONE_VIEWPORT }));
