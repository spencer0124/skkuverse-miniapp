/** The shape of a miniapp id. The server registry enforces the same pattern. */
export const ID_PATTERN = /^[a-z0-9-]+$/;

/**
 * A callable name the manifest lists and a page passes to `backend.call`. It has
 * no hyphen or underscore: either would break `callableName`'s mapping.
 */
export const FUNCTION_NAME_PATTERN = /^[a-z][a-zA-Z0-9]{0,39}$/;

/**
 * The Cloud Functions name the host calls for `fn`, a name from the manifest's
 * `backend.functions` of the miniapp `id`. An id is `a-z`, `0-9` and `-`, and a
 * function name has no `_`, so the last `_` splits the two and the result names
 * one `(id, fn)` pair.
 */
export function callableName(id: string, fn: string): string {
  return `mini_${id.replaceAll('-', '_')}_${fn}`;
}
