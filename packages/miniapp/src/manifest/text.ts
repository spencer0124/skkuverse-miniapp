import { z } from 'zod';

const TEXT_MAX_LENGTH = 200;
const text = z.string().min(1).max(TEXT_MAX_LENGTH);

/**
 * A user-facing string in each language the app ships. Korean is required and
 * the others fall back to it. A string is shown exactly as written, so
 * whitespace is part of it (` pts` keeps its leading space).
 */
export const localizedText = z.strictObject({
  ko: text,
  en: text.optional(),
  zh: text.optional(),
});

export type LocalizedText = z.infer<typeof localizedText>;

const templated = text.regex(/\{0\}/, 'must contain {0}, where the value goes');

/** A `LocalizedText` in which each language marks, with `{0}`, where a value goes. */
export const localizedTemplate = z.strictObject({
  ko: templated,
  en: templated.optional(),
  zh: templated.optional(),
});

const HEX = '#[0-9A-Fa-f]{6}';
const CHANNEL = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const ALPHA = '(?:0|1|0?\\.\\d+|1\\.0+)';
const RGBA = `rgba\\(\\s*${CHANNEL}\\s*,\\s*${CHANNEL}\\s*,\\s*${CHANNEL}\\s*,\\s*${ALPHA}\\s*\\)`;

/** `#RRGGBB`, either case. */
export const hexColor = z.string().regex(new RegExp(`^${HEX}$`), 'must be a #RRGGBB colour');

/** `#RRGGBB` or `rgba(r, g, b, a)`, for a colour that may be translucent. */
export const color = z.string().regex(new RegExp(`^(?:${HEX}|${RGBA})$`), 'must be #RRGGBB or rgba(r, g, b, a)');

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
