// @vitest-environment happy-dom
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ListRow, SDSProvider } from '../src';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function texts(element: ReactElement) {
  await act(async () => root.render(<SDSProvider>{element}</SDSProvider>));
  const box = container.firstElementChild as HTMLElement;
  return { box, lines: [...box.children] as HTMLElement[] };
}

describe('ListRow.Texts', () => {
  it('shows each line it is given, on the left', async () => {
    const { box, lines } = await texts(<ListRow.Texts top="a" middle="b" bottom="c" />);
    expect(lines.map((line) => line.textContent)).toEqual(['a', 'b', 'c']);
    expect(box.style.alignItems).toBe('flex-start');
  });

  it('aligns its lines right with align="right"', async () => {
    const { box, lines } = await texts(<ListRow.Texts align="right" top="a" bottom="c" />);
    expect(lines.map((line) => line.textContent)).toEqual(['a', 'c']);
    expect(box.style.alignItems).toBe('flex-end');
  });

  it('keeps each line to one, cut with an ellipsis, by default', async () => {
    const { lines } = await texts(<ListRow.Texts top="a" bottom="c" />);
    for (const line of lines) {
      expect(line.style.whiteSpace).toBe('nowrap');
      expect(line.style.textOverflow).toBe('ellipsis');
    }
  });

  it('lets a line wrap when its numberOfLines is above one', async () => {
    const { lines } = await texts(<ListRow.Texts top="a" bottom="a long sentence" bottomProps={{ numberOfLines: 2 }} />);
    const [top, bottom] = lines;
    expect(top!.style.whiteSpace).toBe('nowrap');
    expect(bottom!.style.whiteSpace).toBe('');
    expect(bottom!.style.overflow).toBe('hidden');
  });

  it('aligns the text of a wrapped line the way it aligns the lines', async () => {
    const wrap = { numberOfLines: 2 };
    const right = await texts(<ListRow.Texts align="right" top="a" bottom="a long sentence" bottomProps={wrap} />);
    expect(getComputedStyle(right.lines[1]!).textAlign).toBe('right');
    const legacy = await texts(<ListRow.Texts type="Right2RowTypeA" top="a" bottom="a long sentence" bottomProps={wrap} />);
    expect(getComputedStyle(legacy.lines[1]!).textAlign).toBe('right');
    container.style.textAlign = 'center';
    const left = await texts(<ListRow.Texts top="a" bottom="a long sentence" bottomProps={wrap} />);
    expect(getComputedStyle(left.lines[1]!).textAlign).toBe('left');
  });

  it('takes a line style from its props', async () => {
    const { lines } = await texts(<ListRow.Texts top="a" topProps={{ typography: 't5', fontWeight: 'bold', color: 'red' }} />);
    expect(lines[0]!.style.fontSize).toBe('17px');
    expect(lines[0]!.style.fontWeight).toBe('700');
    expect(lines[0]!.style.color).toBe('red');
  });

  it('still reads the row count and the alignment from a type', async () => {
    const two = await texts(<ListRow.Texts type="2RowTypeA" top="a" middle="b" bottom="c" />);
    expect(two.lines.map((line) => line.textContent)).toEqual(['a', 'c']);
    expect(two.box.style.alignItems).toBe('flex-start');
    const right = await texts(<ListRow.Texts type="Right1RowTypeA" top="a" bottom="c" />);
    expect(right.lines.map((line) => line.textContent)).toEqual(['a']);
    expect(right.box.style.alignItems).toBe('flex-end');
  });
});
