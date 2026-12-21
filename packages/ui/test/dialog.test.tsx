// @vitest-environment happy-dom
import { act, StrictMode, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog, SDSProvider } from '../src';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  window.history.pushState({ page: 'start' }, '');
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = (element: ReactElement) => act(async () => root.render(<SDSProvider>{element}</SDSProvider>));

const back = () => act(async () => window.history.back());

describe('Dialog and the back button', () => {
  it('adds one history entry while open, however often it re-renders with a new onClose', async () => {
    const before = window.history.length;
    for (let i = 0; i < 4; i += 1) await render(<Dialog.Alert open title="t" onClose={() => {}} />);
    expect(window.history.length).toBe(before + 1);
  });

  it('closes on back with the onClose it was last rendered with', async () => {
    const first = vi.fn();
    const last = vi.fn();
    await render(<Dialog.Alert open title="t" onClose={first} />);
    await render(<Dialog.Alert open title="t" onClose={last} />);
    await back();
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
  });

  it('takes its entry back off the history when it closes another way', async () => {
    const before = window.history.state;
    await render(<Dialog.Alert open title="t" onClose={() => {}} />);
    expect(window.history.state).not.toEqual(before);
    await render(<Dialog.Alert open={false} title="t" onClose={() => {}} />);
    expect(window.history.state).toEqual(before);
  });

  it('takes its entry back off the history when it unmounts while open', async () => {
    const before = window.history.state;
    await render(<Dialog.Alert open title="t" onClose={() => {}} />);
    await render(<></>);
    expect(window.history.state).toEqual(before);
  });

  it('leaves an entry the page pushed over its own when it closes', async () => {
    await render(<Dialog.Alert open title="t" onClose={() => {}} />);
    window.history.pushState({ page: 'next' }, '');
    await render(<Dialog.Alert open={false} title="t" onClose={() => {}} />);
    expect(window.history.state).toEqual({ page: 'next' });
  });

  it('keeps one entry and stays open under StrictMode', async () => {
    const before = window.history.length;
    const onClose = vi.fn();
    await act(async () =>
      root.render(
        <StrictMode>
          <SDSProvider>
            <Dialog.Alert open title="t" onClose={onClose} />
          </SDSProvider>
        </StrictMode>,
      ),
    );
    expect(window.history.length).toBe(before + 1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on the first back after a reload, past the entry the last load left behind', async () => {
    const reload = async () => {
      vi.resetModules();
      return import('../src');
    };
    const last = await reload();
    await act(async () => root.render(<last.SDSProvider><last.Dialog.Alert open title="t" onClose={() => {}} /></last.SDSProvider>));
    const left: unknown = window.history.state;
    await render(<></>);
    window.history.pushState(left, '');

    const onClose = vi.fn();
    const next = await reload();
    await act(async () => root.render(<next.SDSProvider><next.Dialog.Alert open title="t" onClose={onClose} /></next.SDSProvider>));
    await back();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves another open dialog open when it takes its entry off', async () => {
    const lower = vi.fn();
    const middle = vi.fn();
    const stack = (top: boolean) => (
      <>
        <Dialog.Alert open title="lower" onClose={lower} />
        <Dialog.Alert open title="middle" onClose={middle} />
        <Dialog.Alert open={top} title="top" onClose={() => {}} />
      </>
    );
    await render(stack(true));
    await render(stack(false));
    expect(lower).not.toHaveBeenCalled();
    expect(middle).not.toHaveBeenCalled();

    await back();
    expect(middle).toHaveBeenCalledTimes(1);
    expect(lower).not.toHaveBeenCalled();
  });

  it('leaves a dialog under a page entry open when the dialog above it closes', async () => {
    const lower = vi.fn();
    const both = (upper: boolean) => (
      <>
        <Dialog.Alert open title="lower" onClose={lower} />
        <Dialog.Alert open={upper} title="upper" onClose={() => {}} />
      </>
    );
    await render(both(false));
    window.history.pushState({ page: 'between' }, '');
    await render(both(true));
    await render(both(false));
    expect(window.history.state).toEqual({ page: 'between' });
    expect(lower).not.toHaveBeenCalled();
  });

  it('still closes on the next back after another dialog closed with no one listening', async () => {
    await render(<Dialog.Alert open title="t" onClose={() => {}} />);
    await render(<></>);
    const onClose = vi.fn();
    await render(<Dialog.Alert open title="t" onClose={onClose} />);
    await back();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('pushes nothing when closeOnBackEvent is false', async () => {
    const before = window.history.length;
    await render(<Dialog.Alert open title="t" closeOnBackEvent={false} onClose={() => {}} />);
    expect(window.history.length).toBe(before);
  });
});
