import { createRoot } from 'react-dom/client';
import { MiniappRoot } from '@skkuverse/miniapp/react';
import { type FakeManifest } from '@skkuverse/miniapp/testing';
import { SDSProvider } from '@skkuverse/ui';
import '../../shared/host-panel.css';
import { installDemoHost } from '../../shared/demo-host';
import { mountHostPanel } from '../../shared/host-panel';
import './style.css';
import Home from './Home';
import manifest from '../public/skkuverse.json';
import { sheetFor } from './panel';

const host = installDemoHost({ manifest: manifest as FakeManifest });

createRoot(document.getElementById('screen')!).render(
  <MiniappRoot id="eskara-home" browser="allow">
    <SDSProvider>
      <Home />
    </SDSProvider>
  </MiniappRoot>,
);

mountHostPanel({
  frame: document.getElementById('frame')!,
  panel: document.getElementById('panel')!,
  host,
  sheet: sheetFor,
});
