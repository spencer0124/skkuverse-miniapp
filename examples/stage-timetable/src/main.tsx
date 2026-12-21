import { createRoot } from 'react-dom/client';
import { MiniappRoot } from '@skkuverse/miniapp/react';
import { type FakeManifest } from '@skkuverse/miniapp/testing';
import { SDSProvider } from '@skkuverse/ui';
import manifest from '../public/skkuverse.json';
import { installDemoHost } from '../../shared/demo-host';
import App from './App';

const host = installDemoHost({ manifest: manifest as FakeManifest });

createRoot(document.getElementById('root')!).render(
  <MiniappRoot id="stage-timetable" browser="allow">
    <SDSProvider>
      <App host={host} />
    </SDSProvider>
  </MiniappRoot>,
);
