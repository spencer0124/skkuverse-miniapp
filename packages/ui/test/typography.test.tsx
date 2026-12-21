// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { Badge, Button, Dialog, ListRow, Paragraph, SDSProvider, TextField } from '../src';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('the font every component sets', () => {
  it('falls back to a sans-serif face on a page that loads no WantedSans', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    await act(async () =>
      root.render(
        <SDSProvider>
          <Paragraph>p</Paragraph>
          <Button>b</Button>
          <Badge size="small" color="blue" variant="fill">
            badge
          </Badge>
          <ListRow contents={<ListRow.Texts type="2RowTypeA" top="t" bottom="b" />} />
          <TextField variant="box" label="l" value="v" onChange={() => {}} />
          <Dialog.Alert open title={<Dialog.Title>d</Dialog.Title>} onClose={() => {}} />
        </SDSProvider>,
      ),
    );
    const families = [...document.querySelectorAll<HTMLElement>('[style]')].map((el) => el.style.fontFamily).filter(Boolean);
    expect(families.length).toBeGreaterThanOrEqual(6);
    for (const family of families) {
      const faces = family.split(',').map((face) => face.trim());
      expect(faces[0]).toBe('WantedSans');
      expect(faces.at(-1)).toBe('sans-serif');
    }
    await act(async () => root.unmount());
    container.remove();
  });
});
