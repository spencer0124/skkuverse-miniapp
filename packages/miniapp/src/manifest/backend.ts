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
 * `Origin`: lowercase, no path, no userinfo, and no `:443`. The host is a DNS
 * name whose last label starts with a letter. The URL standard reads a host
 * that ends in a number as an IPv4 address, so `test.42` and `999.0.0.1` are
 * not origins, and an IP address is not accepted at all.
 */
const ORIGIN = new RegExp(`^https://(?:${HOST_LABEL}\\.)*[a-z](?:[a-z0-9-]*[a-z0-9])?(?::${PORT})?$`);

const origin = z
  .string()
  .regex(ORIGIN, 'must be a lowercase https origin with a DNS name and no path, such as https://api.example.com');

/** Where a page's server side lives. */
export const backendSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({
    kind: z.literal('firebase'),
    functions: uniqueItems(z.string().regex(FUNCTION_NAME, `must match ${FUNCTION_NAME.source}`)).min(1),
  }),
  z.strictObject({ kind: z.literal('pages') }),
  z.strictObject({
    kind: z.literal('http'),
    origins: uniqueItems(origin).min(1).describe('The https origins the page may call: a DNS name and an optional port, no path.'),
  }),
]);

export type Backend = z.infer<typeof backendSchema>;
