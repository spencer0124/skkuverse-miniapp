import { createRoot } from 'react-dom/client';
import { MiniappRoot } from '@skkuverse/miniapp/react';
import { type FakeManifest } from '@skkuverse/miniapp/testing';
import { SDSProvider } from '@skkuverse/ui';
import manifest from '../public/skkuverse.json';
import { installDemoHost } from '../../shared/demo-host';
import App from './App';

// The fake host reads the manifest the package ships, so the page is granted what it declares and nothing else.
// WHY: the page does not import `@skkuverse/miniapp/manifest`. Its zod build probes `new Function`, which a page CSP reports as a violation.
const host = installDemoHost({ manifest: manifest as FakeManifest });

createRoot(document.getElementById('root')!).render(
  <MiniappRoot id="stage-timetable" browser="allow">
    <SDSProvider>
      <App host={host} />
    </SDSProvider>
  </MiniappRoot>,
);
