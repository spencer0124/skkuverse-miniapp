import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toBoxShadow } from '../src/internal/style.ts';

describe('toBoxShadow', () => {
  it('applies the opacity to a hex colour', () => {
    assert.equal(toBoxShadow('#000000', 0, 1, 3, 0.15), '0px 1px 3px rgba(0, 0, 0, 0.15)');
  });

  it('applies the opacity to an rgb() colour', () => {
    assert.equal(toBoxShadow('rgb(10, 20, 30)', 0, 2, 10, 0.2), '0px 2px 10px rgba(10, 20, 30, 0.2)');
  });

  it("multiplies the opacity into an rgba() colour's alpha", () => {
    assert.equal(toBoxShadow('rgba(0, 0, 0, 0.5)', 0, 2, 10, 0.2), '0px 2px 10px rgba(0, 0, 0, 0.1)');
  });
});
