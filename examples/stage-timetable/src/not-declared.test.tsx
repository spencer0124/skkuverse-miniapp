import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '@skkuverse/miniapp/manifest';
import { createFakeHost } from '@skkuverse/miniapp/testing';
import json from '../public/skkuverse.json';
import { button, renderPage } from './render';

describe('the stage timetable when the manifest does not declare share', () => {
  it('draws no Share button and still sends the haptic tap', async () => {
    const host = createFakeHost({ manifest: { ...parseManifest(json), capabilities: ['haptic'] } });
    const container = await renderPage(host);
    expect(button(container, 'Share')).toBeUndefined();
    await act(async () => button(container, 'Star')!.click());
    expect(host.methods()).toEqual(['app.ready', 'haptic.impact']);
  });
});
