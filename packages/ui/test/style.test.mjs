import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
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

  it.each([
    ['greyOpacity50', '#00173305', 'rgba(0, 23, 51, 0.02)'],
    ['greyOpacity200', '#001B371A', 'rgba(0, 27, 55, 0.10)'],
    ['greyOpacity500', '#03183275', 'rgba(3, 24, 50, 0.46)'],
    ['greyOpacity800', '#000C1ECC', 'rgba(0, 12, 30, 0.80)'],
    ['greyOpacity900', '#020913E8', 'rgba(2, 9, 19, 0.91)'],
    ['scrim', '#00000080', 'rgba(0, 0, 0, 0.5)'],
    ['scrimGlass', '#00000033', 'rgba(0, 0, 0, 0.2)'],
  ])('shades %s as it did when the token was an rgba() string', (_name, hex8, rgba) => {
    assert.equal(toBoxShadow(hex8, 0, 2, 10, 0.2), toBoxShadow(rgba, 0, 2, 10, 0.2));
  });

  it('reads the alpha of a short #RGBA colour', () => {
    assert.equal(toBoxShadow('#0008', 0, 2, 10, 0.5), '0px 2px 10px rgba(0, 0, 0, 0.265)');
  });
});
