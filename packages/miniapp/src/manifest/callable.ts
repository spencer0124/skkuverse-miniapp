import { callableName } from '../protocol';

/**
 * EVIDENCE: a Cloud Functions name starts with a letter, takes up to 62 letters,
 * numbers, hyphens or underscores after it, and ends in a letter or a number,
 * which is 63 characters at most (docs.cloud.google.com/functions/docs/deploy,
 * "The function name must start with a letter followed by up to 62 letters,
 * numbers, hyphens, or underscores").
 */
export const CALLABLE_NAME_MAX_LENGTH = 63;

/** A function whose callable name is too long for Cloud Functions. */
export interface LongCallable {
  /** Where the function sits in `backend.functions`. */
  readonly index: number;
  readonly name: string;
}

/** The functions of miniapp `id` whose `callableName` is over `CALLABLE_NAME_MAX_LENGTH`. */
export function longCallables(id: string, functions: readonly string[]): LongCallable[] {
  return functions.flatMap((fn, index) => {
    const name = callableName(id, fn);
    return name.length > CALLABLE_NAME_MAX_LENGTH ? [{ index, name }] : [];
  });
}
