import { z } from 'zod';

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
