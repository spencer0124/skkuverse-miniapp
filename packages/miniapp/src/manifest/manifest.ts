import { z } from 'zod';
import { backendSchema } from './backend';
import { capabilitySchema } from './capability';
import { gameSchema } from './game';
import { shellSchema } from './shell';
import { uniqueItems } from './text';

/** The shape of a miniapp id. The server registry enforces the same pattern. */
export const ID_PATTERN = /^[a-z0-9-]+$/;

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
  presentation: z.literal('shell'),
  shell: shellSchema,
  game: z.never({ error: 'is not allowed when presentation is "shell"' }).optional(),
});

const gameManifest = z.strictObject({
  ...common,
  presentation: z.literal('game'),
  game: gameSchema,
  shell: z.never({ error: 'is not allowed when presentation is "game"' }).optional(),
});

const coupled = z.looseObject({ capabilities: z.array(capabilitySchema), backend: backendSchema });

/**
 * The `backend` capability is the host calling the page's Firebase callables
 * for it, so it goes with `backend.kind` `firebase` and with nothing else. The
 * rule reads two fields, so it runs whenever those two are valid, even when
 * another part of the manifest is not, and one parse reports every problem.
 */
export const manifestSchema = z
  .discriminatedUnion('presentation', [shellManifest, gameManifest])
  .superRefine(
    (manifest, ctx) => {
      const declared = manifest.capabilities.includes('backend');
      const firebase = manifest.backend.kind === 'firebase';
      if (firebase && !declared) {
        ctx.addIssue({ code: 'custom', path: ['capabilities'], message: 'must include "backend" when backend.kind is "firebase"' });
      }
      if (declared && !firebase) {
        ctx.addIssue({
          code: 'custom',
          path: ['capabilities'],
          message: `"backend" needs backend.kind "firebase", and backend.kind is "${manifest.backend.kind}"`,
        });
      }
    },
    { when: ({ value }) => coupled.safeParse(value).success },
  )
  .meta({
    title: 'skkuverse miniapp manifest',
    description: 'What a skkuverse miniapp declares: how it is presented, what the host may grant it, and where its backend lives.',
  });

export type Manifest = z.infer<typeof manifestSchema>;
export type Presentation = Manifest['presentation'];
export type ShellManifest = Extract<Manifest, { presentation: 'shell' }>;
export type GameManifest = Extract<Manifest, { presentation: 'game' }>;

export interface ManifestIssue {
  /** Where in the manifest, as `game.overlay.controls[0].key`. `(root)` for the whole value. */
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

function formatPath(path: readonly PropertyKey[]): string {
  let out = '';
  for (const segment of path) {
    if (typeof segment === 'number') out += `[${segment}]`;
    else out += out === '' ? String(segment) : `.${String(segment)}`;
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
  throw new ManifestError(toIssues(result.error));
}
