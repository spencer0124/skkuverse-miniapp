import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CAPABILITIES, manifestSchema } from '../src/manifest';

// `schema/skkuverse.schema.json` is what an editor reads for the `$schema` of a
// manifest. This test holds it to the zod schema, so it fails when the file is
// stale. `pnpm schema:gen` rewrites it, and `pnpm schema:check` runs only this.
describe('schema/skkuverse.schema.json', () => {
  it('is what the manifest schema generates, as JSON Schema 2020-12', async () => {
    const generated = `${JSON.stringify(z.toJSONSchema(manifestSchema, { target: 'draft-2020-12' }), null, 2)}\n`;
    await expect(generated).toMatchFileSnapshot('../schema/skkuverse.schema.json');
  });

  it('lists every capability, leaderboard included, for each presentation, so an editor accepts what the parser does', () => {
    const schema = JSON.parse(readFileSync(new URL('../schema/skkuverse.schema.json', import.meta.url), 'utf8')) as {
      oneOf: { properties: { capabilities: { items: { enum: string[] } } } }[];
    };
    expect(schema.oneOf).toHaveLength(2);
    for (const branch of schema.oneOf) expect(branch.properties.capabilities.items.enum).toEqual([...CAPABILITIES]);
    expect(CAPABILITIES).toContain('leaderboard');
  });
});
