import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { button, renderPage } from './render';

describe('the stage timetable in a plain browser', () => {
  it('sends nothing and draws no Share button', async () => {
    const container = await renderPage(null);
    await act(async () => button(container, 'Star')!.click());
    expect(button(container, 'Share')).toBeUndefined();
    expect((window as { ReactNativeWebView?: unknown }).ReactNativeWebView).toBeUndefined();
  });
});
