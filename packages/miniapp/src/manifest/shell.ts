import { z } from 'zod';

/** `#RRGGBB`, either case. */
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'must be a #RRGGBB colour');

/** The shell the app draws around a `shell` page. Every field is required. */
export const shellSchema = z.strictObject({
  bar: z.enum(['top', 'bottom', 'none']).describe('Where the app draws the name pill.'),
  header: z.enum(['opaque', 'overlay']).describe('Whether the page starts below the header or under it.'),
  statusBar: z.enum(['dark', 'light']).describe('Status bar icon colour: dark icons for a light page.'),
  background: hexColor.describe('Painted behind the web view while it loads and on overscroll.'),
});
