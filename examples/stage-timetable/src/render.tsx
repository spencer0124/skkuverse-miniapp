import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MiniappRoot } from '@skkuverse/miniapp/react';
import { type FakeHost } from '@skkuverse/miniapp/testing';
import { SDSProvider } from '@skkuverse/ui';
import App from './App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pageRendered = false;

export async function renderPage(host: FakeHost | null): Promise<HTMLElement> {
  if (pageRendered) throw new Error('renderPage renders one page per test file: the SDK keeps one handshake per window, so a second page sends no app.ready');
  pageRendered = true;
  host?.install();
  const container = document.createElement('div');
  document.body.append(container);
  await act(async () => {
    createRoot(container).render(
      <MiniappRoot id="stage-timetable" browser="allow">
        <SDSProvider>
          <App host={host} />
        </SDSProvider>
      </MiniappRoot>,
    );
  });
  await act(async () => host?.flush());
  return container;
}

export const button = (container: HTMLElement, label: string) => [...container.querySelectorAll('button')].find((b) => b.textContent === label);
