import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '@skkuverse/miniapp/manifest';
import { createFakeHost } from '@skkuverse/miniapp/testing';
import json from '../public/skkuverse.json';
import { button, renderPage } from './render';

describe('the stage timetable on the fake host', () => {
  it('sends app.ready, then a haptic tap for Star and a share for Share', async () => {
    const host = createFakeHost({ manifest: parseManifest(json) });
    const container = await renderPage(host);
    await act(async () => button(container, 'Star')!.click());
    await act(async () => button(container, 'Share')!.click());
    expect(host.methods()).toEqual(['app.ready', 'haptic.impact', 'share.open']);
  });
});
