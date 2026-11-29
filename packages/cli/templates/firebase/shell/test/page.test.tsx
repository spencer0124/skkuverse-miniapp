import { MiniappRoot } from '@skkuverse/miniapp/react';
import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import Page from '../src/Page';

it('draws the package id, with the button off until the app answers', () => {
  const html = renderToString(
    <MiniappRoot id="__ID__" browser="allow">
      <Page />
    </MiniappRoot>,
  );
  expect(html).toContain('__ID__');
  expect(html).toMatch(/<button[^>]*disabled/);
});
