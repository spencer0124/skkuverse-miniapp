import { describe, expect, it } from 'vitest';
import { renderPage } from './render';

describe('renderPage', () => {
  it('refuses a second page in the same window', async () => {
    await renderPage(null);
    await expect(renderPage(null)).rejects.toThrow('one page per test file');
  });
});
