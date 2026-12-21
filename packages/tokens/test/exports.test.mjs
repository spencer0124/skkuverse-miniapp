import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as tokens from '../dist/index.js';

const published = {
  SdsColors: [
    'grey50', 'grey100', 'grey200', 'grey300', 'grey400', 'grey500', 'grey600', 'grey700', 'grey800', 'grey900',
    'greyOpacity50', 'greyOpacity200', 'greyOpacity500', 'greyOpacity800', 'greyOpacity900', 'whiteOpacity900',
    'blue50', 'blue200', 'blue400', 'blue500', 'blue600', 'blue700',
    'red50', 'red500', 'green50', 'green500', 'orange50', 'orange500',
    'yellow50', 'yellow400', 'yellow500', 'yellow800', 'yellow900',
    'teal50', 'teal500', 'purple500', 'highlight', 'scrim', 'scrimGlass',
    'background', 'greyBackground', 'layeredBackground', 'floatedBackground',
    'brand', 'brandLight', 'brandDark',
  ],
  SdsTypo: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 'sub5', 'sub8', 'sub10', 'sub12', 'sub13'],
  SdsSpacing: ['xxs', 'xs', 'sm', 'md', 'base', 'lg', 'xl', 'xxl'],
  SdsRadius: ['xs', 'sm', 'md', 'lg', 'xl', 'full'],
  CssTypo: ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 'sub5', 'sub8', 'sub10', 'sub12', 'sub13'],
  CssSpacing: ['xxs', 'xs', 'sm', 'md', 'base', 'lg', 'xl', 'xxl'],
  CssRadius: ['xs', 'sm', 'md', 'lg', 'xl', 'full'],
};

test('the package exports every name it has published', () => {
  const names = [...Object.keys(published), 'textStyleToCss'].sort();
  assert.deepEqual(names.filter((name) => !(name in tokens)), []);
});

for (const [name, keys] of Object.entries(published)) {
  test(`${name} keeps every published key`, () => {
    assert.deepEqual(keys.filter((key) => !(key in tokens[name])), []);
  });
}

test('SdsTypo keeps its published sizes', () => {
  const sizes = Object.fromEntries(
    Object.entries(tokens.SdsTypo).map(([key, { fontSize, lineHeight, fontWeight }]) => [key, [fontSize, lineHeight, fontWeight]]),
  );
  assert.deepEqual(sizes, {
    t1: [30, 40, '700'],
    t2: [26, 35, '700'],
    t3: [22, 31, '700'],
    t4: [20, 29, '700'],
    t5: [17, 25.5, '400'],
    t6: [15, 22.5, '400'],
    t7: [13, 19.5, '400'],
    sub5: [24, 33, '700'],
    sub8: [19, 28, '400'],
    sub10: [16, 24, '400'],
    sub12: [12, 18, '400'],
    sub13: [11, 16.5, '600'],
  });
});

test('textStyleToCss turns a text style into CSS units', () => {
  assert.deepEqual(tokens.textStyleToCss(tokens.SdsTypo.t6), {
    fontFamily: 'WantedSans',
    fontSize: '15px',
    lineHeight: '22.5px',
    fontWeight: '400',
  });
});
