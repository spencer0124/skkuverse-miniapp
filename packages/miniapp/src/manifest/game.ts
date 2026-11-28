import { z } from 'zod';
import { color, hexColor, localizedTemplate, localizedText } from './text';

/**
 * A stat key and a `hit` have the shapes `parseGameOver` in `./protocol`
 * accepts, and a result carries at most eight stats, so a result card has at
 * most eight rows.
 */
const STAT_KEY = /^[a-zA-Z][a-zA-Z0-9]{0,23}$/;
const DETAILS_MAX = 8;
/** A `hit` a headline names: a letter first, so `__proto__` is not one, and at most 32 characters. */
const HIT_KEY = /^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/;

/**
 * Zod's record skips an own key named `__proto__` without a word, while the
 * JSON Schema rejects it by `HIT_KEY`. This reports it, so the two agree.
 */
const headlineByHit = z.preprocess(
  (value, ctx) => {
    if (typeof value === 'object' && value !== null && Object.hasOwn(value, '__proto__')) {
      ctx.issues.push({ code: 'custom', input: value, path: ['__proto__'], message: 'is not a known key' });
    }
    return value;
  },
  z.record(z.string().regex(HIT_KEY, `must match ${HIT_KEY.source}`), localizedText),
);

/** What the host's overlay says, whichever anchor places it. */
const overlayText = {
  subtitle: localizedText.describe('The line under the title on the start screen.'),
  stageTitle: localizedText.optional().describe('The start screen title, when it is not the game title.'),
  showBest: z.boolean().describe('Show the best score on this device on the start screen.'),
  startPrompt: localizedText
    .optional()
    .describe('The pulsing start prompt. Leave it out when the page draws its own start control.'),
  pauseCard: z
    .strictObject({ subtitle: localizedText })
    .optional()
    .describe('The card shown while the run is paused. The host supplies its title.'),
  hint: localizedText.optional().describe('A line shown while the run is going, for as long as the host shows controls.'),
  controls: z
    .array(
      z.strictObject({
        key: localizedText.describe('The badge: what the player does, in a word.'),
        label: localizedText.describe('What that does.'),
      }),
    )
    .min(1)
    .max(4)
    .optional()
    .describe('The control legend on the start screen.'),
};

/**
 * Where the overlay sits. A number belongs to the anchor that reads it, and
 * another anchor carrying it is an error.
 */
const overlay = z.discriminatedUnion('anchor', [
  z.strictObject({ anchor: z.literal('center'), ...overlayText }),
  z.strictObject({ anchor: z.literal('reportedRect'), ...overlayText }),
  z.strictObject({
    anchor: z.literal('topBand'),
    ratio: z
      .number()
      .gt(0)
      .lt(1)
      .describe('The share of the screen height, from the top, that holds the title and the pause card.'),
    ...overlayText,
  }),
  z.strictObject({
    anchor: z.literal('belowChrome'),
    offset: z.number().min(0).describe('Points below the top inset where the title block starts.'),
    height: z.number().gt(0).describe('Points the title block spans.'),
    ...overlayText,
  }),
]);

const detail = z.strictObject({
  stat: z.string().regex(STAT_KEY, `must match ${STAT_KEY.source}`).describe('The `game.over` stat this row shows.'),
  label: localizedText,
  value: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('template'), text: localizedTemplate }),
    z.strictObject({
      kind: z.literal('enum'),
      names: z.array(localizedText).min(1).describe('The name of each value of the stat, indexed by it.'),
    }),
  ]),
  hideIfZero: z
    .boolean()
    .optional()
    .describe('Leave the row out when the stat is 0. A row shows whenever its stat is present otherwise.'),
});

/** What a `game` presentation declares, so the host can draw its half of the screen without the page. */
export const gameSchema = z.strictObject({
  title: localizedText.describe('The name on the home tile.'),
  emoji: z.string().min(1).max(16).describe('The emoji on the home tile.'),
  background: hexColor.describe('The colour behind the page.'),
  scrim: color.describe('The colour laid over the page behind the result panel.'),
  palette: z.strictObject({
    ink: color.describe('Title, pause title and badge text.'),
    softInk: color.describe('Subtitle text.'),
    pauseFill: color.describe('The pause card fill.'),
    pauseSoftInk: color.optional().describe('The pause card subtitle. Defaults to softInk.'),
    promptInk: color.optional().describe('The start prompt and the control labels. Defaults to ink.'),
  }),
  overlay,
  score: z.strictObject({
    order: z.enum(['asc', 'desc']).describe('Which score is better: the lower or the higher.'),
    format: z.enum(['number', 'time_ms']).describe('`time_ms` reads as m:ss.cc.'),
    unit: localizedText.optional().describe('Written after the score. Leave it out for a time.'),
  }),
  headline: z
    .strictObject({
      byHit: headlineByHit
        .optional()
        .describe('The result line for each `hit` the page reports. The page picks the hit, so read this with Object.hasOwn.'),
      default: localizedText.describe('The result line for any other `hit`.'),
    }),
  details: z.array(detail).max(DETAILS_MAX).optional().describe('The rows the result panel shows beside the score.'),
  pauses: z.boolean().describe('Whether Android back pauses a run. A game without a pause is left at once.'),
  keyboard: z.boolean().describe('Whether the web view lets the page raise the keyboard.'),
  sound: z.boolean().describe('Whether the game has sound. The host shows a sound switch and tells the page its state.'),
});
