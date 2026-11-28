import { renderToString } from 'react-dom/server';
import { expect, it } from 'vitest';
import Page from '../src/Page';

it('draws the package id', () => {
  expect(renderToString(<Page />)).toContain('__ID__');
});
