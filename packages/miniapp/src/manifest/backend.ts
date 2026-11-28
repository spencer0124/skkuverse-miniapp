import { z } from 'zod';
import { uniqueItems } from './text';

/**
 * A callable name the host maps to a Cloud Functions name, so it has no
 * hyphen or underscore: either would break that mapping.
 */
const FUNCTION_NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;

const HOST_LABEL = '[a-z0-9](?:[a-z0-9-]*[a-z0-9])?';
const PORT = '(?!443$)(?:[1-9]\\d{0,3}|[1-5]\\d{4}|6[0-4]\\d{3}|65[0-4]\\d{2}|655[0-2]\\d|6553[0-5])';
/**
 * The canonical form of an https origin, which is what a browser sends in
 * `Origin`: lowercase, no path, no userinfo, and no `:443`.
 */
const ORIGIN = new RegExp(`^https://${HOST_LABEL}(?:\\.${HOST_LABEL})*(?::${PORT})?$`);

const origin = z
  .string()
  .regex(ORIGIN, 'must be a lowercase https origin with no path, such as https://api.example.com');

/** Where a page's server side lives. */
export const backendSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({
    kind: z.literal('firebase'),
    functions: uniqueItems(z.string().regex(FUNCTION_NAME, `must match ${FUNCTION_NAME.source}`)).min(1),
  }),
  z.strictObject({ kind: z.literal('pages') }),
  z.strictObject({ kind: z.literal('http'), origins: uniqueItems(origin).min(1) }),
]);

export type Backend = z.infer<typeof backendSchema>;
