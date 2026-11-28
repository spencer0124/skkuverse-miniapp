import { expect, it } from 'vitest';
import { best, keep } from '../src/best';

// The tests run in node, which has no localStorage, so this is a device that keeps nothing.
it('keeps the best score of the page when the device keeps none', () => {
  expect(best()).toBe(0);
  expect(keep(10)).toBe(10);
  expect(keep(2)).toBe(10);
  expect(best()).toBe(10);
  expect(keep(12)).toBe(12);
});
