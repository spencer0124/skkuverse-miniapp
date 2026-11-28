import { z } from 'zod';

/**
 * An array whose items are all different. JSON Schema states it as
 * `uniqueItems`, so an editor flags a repeat too. A repeat is reported even
 * when another item is invalid, so one parse names both.
 */
export function uniqueItems<T extends z.ZodType<string>>(item: T) {
  return z
    .array(item)
    .superRefine(
      (items, ctx) => {
        const seen = new Set<string>();
        items.forEach((value, index) => {
          if (typeof value !== 'string') return;
          if (seen.has(value)) ctx.addIssue({ code: 'custom', path: [index], message: `duplicate "${value}"` });
          seen.add(value);
        });
      },
      { when: ({ value }) => Array.isArray(value) },
    )
    .meta({ uniqueItems: true });
}
