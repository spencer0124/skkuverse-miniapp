import { z } from 'zod';
import { ID_PATTERN, type Presentation } from '../protocol';
import { backendSchema, type Backend } from './backend';
import { CALLABLE_NAME_MAX_LENGTH, longCallables } from './callable';
import { capabilitySchema } from './capability';
import { backendCouplingProblem } from './coupling';
import { shellSchema } from './shell';
import { uniqueItems } from './unique-items';

const common = {
  $schema: z.string().optional().describe('The URL of this schema, for the editor.'),
  id: z.string().regex(ID_PATTERN, `must match ${ID_PATTERN.source}`).describe('The miniapp id. Never changes once registered.'),
  capabilities: uniqueItems(capabilitySchema).describe(
    'What the host may grant the page. Include "backend" when backend.kind is "firebase", and only then.',
  ),
  backend: backendSchema.describe("Where the page's server side lives."),
};

const shellManifest = z.strictObject({
  ...common,
  presentation: z.literal('shell').describe('The app draws its full bar around the page, as the `shell` block says.'),
  shell: shellSchema,
});

const gameManifest = z.strictObject({
  ...common,
  presentation: z.literal('game').describe('The app draws a transparent bar with the close button only. The page draws everything else.'),
  shell: z.never({ error: 'is not allowed when presentation is "game"' }).optional(),
});

function checkCoupling(
  manifest: { capabilities: readonly unknown[]; backend: { kind: string } },
  ctx: { addIssue(issue: { code: 'custom'; path: string[]; message: string }): void },
): void {
  const { kind } = manifest.backend;
  const problem = backendCouplingProblem(kind, manifest.capabilities);
  if (problem === 'undeclared') {
    ctx.addIssue({ code: 'custom', path: ['capabilities'], message: 'must include "backend" when backend.kind is "firebase"' });
  }
  if (problem === 'unneeded') {
    ctx.addIssue({ code: 'custom', path: ['capabilities'], message: `"backend" needs backend.kind "firebase", and backend.kind is "${kind}"` });
  }
}

const couplingJsonSchema = {
  if: {
    type: 'object',
    properties: { backend: { type: 'object', properties: { kind: { const: 'firebase' } }, required: ['kind'] } },
    required: ['backend'],
  },
  then: { type: 'object', properties: { capabilities: { type: 'array', contains: { const: 'backend' } } }, required: ['capabilities'] },
  else: { type: 'object', properties: { capabilities: { not: { type: 'array', contains: { const: 'backend' } } } } },
};

/**
 * The callable names the host derives from `id` and `backend.functions` must fit a
 * Cloud Functions name. JSON Schema cannot say it: the limit sums the lengths of
 * two fields, and a schema compares a length only with a constant.
 */
function checkCallableNames(
  manifest: { id: string; backend: Backend },
  ctx: { addIssue(issue: { code: 'custom'; path: (string | number)[]; message: string }): void },
): void {
  if (manifest.backend.kind !== 'firebase') return;
  for (const { index, name } of longCallables(manifest.id, manifest.backend.functions)) {
    ctx.addIssue({
      code: 'custom',
      path: ['backend', 'functions', index],
      message: `the host calls it "${name}", ${name.length} characters, and a Cloud Functions name has at most ${CALLABLE_NAME_MAX_LENGTH}. Shorten the id or the function name`,
    });
  }
}

const hasCallables = z.looseObject({
  id: z.string(),
  backend: z.looseObject({ kind: z.literal('firebase'), functions: z.array(z.string()) }),
});
const whenCallables = ({ value }: { value: unknown }) => hasCallables.safeParse(value).success;

const coupled = z.looseObject({
  capabilities: z.array(z.unknown()),
  backend: z.looseObject({ kind: z.literal(backendSchema.options.map((option) => option.shape.kind.value)) }),
});
const whenCoupled = ({ value }: { value: unknown }) => coupled.safeParse(value).success;

const commonFields = z.looseObject(common);

/**
 * The manifest as a zod schema. `parseManifest` is the reader that reports
 * every problem in one error.
 */
export const manifestSchema = z
  .discriminatedUnion('presentation', [shellManifest, gameManifest])
  .superRefine(checkCoupling, { when: whenCoupled })
  .superRefine(checkCallableNames, { when: whenCallables })
  .meta({
    title: 'skkuverse miniapp manifest',
    description: 'What a skkuverse miniapp declares: how it is presented, what the host may grant it, and where its backend lives.',
    ...couplingJsonSchema,
  });

export type Manifest = z.infer<typeof manifestSchema>;
export type ShellManifest = Extract<Manifest, { presentation: 'shell' }>;
export type GameManifest = Extract<Manifest, { presentation: 'game' }>;

export interface ManifestIssue {
  /** Where in the manifest, as `backend.functions[0]`. `(root)` for the whole value. */
  readonly path: string;
  readonly message: string;
}

/** Every problem `parseManifest` found, not only the first. */
export class ManifestError extends Error {
  readonly issues: readonly ManifestIssue[];

  constructor(issues: readonly ManifestIssue[]) {
    const count = issues.length === 1 ? '1 problem' : `${issues.length} problems`;
    super(`invalid manifest, ${count}:\n${issues.map((issue) => `  ${issue.path}: ${issue.message}`).join('\n')}`);
    this.name = 'ManifestError';
    this.issues = issues;
  }
}

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function formatPath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const segment of path) {
    if (typeof segment === 'number') out += `[${segment}]`;
    else if (typeof segment === 'symbol' || !IDENTIFIER.test(segment)) out += `[${JSON.stringify(String(segment))}]`;
    else out += out === '' ? segment : `.${segment}`;
  }
  return out === '' ? '(root)' : out;
}

function toIssues(error: z.ZodError): ManifestIssue[] {
  return error.issues.flatMap((issue): ManifestIssue[] => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({ path: formatPath([...issue.path, key]), message: 'is not a known key' }));
    }
    if (issue.code === 'invalid_union' && 'options' in issue && issue.options !== undefined) {
      const options = issue.options.map((option) => JSON.stringify(option)).join(', ');
      return [{ path: formatPath(issue.path), message: `must be one of ${options}` }];
    }
    return [{ path: formatPath(issue.path), message: issue.message }];
  });
}

/**
 * The manifest in `json`, a value `JSON.parse` returned. Strict: a key this
 * version does not know is an error, so a misspelled key never passes as a
 * missing one.
 *
 * @throws {ManifestError} with every issue found.
 */
export function parseManifest(json: unknown): Manifest {
  const result = manifestSchema.safeParse(json);
  if (result.success) return result.data;
  const issues = toIssues(result.error);
  // With no presentation to pick a branch, the union reads no other field, so read the shared ones here.
  if (result.error.issues.some((issue) => issue.code === 'invalid_union' && issue.path.join() === 'presentation')) {
    const rest = commonFields.safeParse(json);
    if (!rest.success) issues.push(...toIssues(rest.error));
  }
  throw new ManifestError(issues);
}
