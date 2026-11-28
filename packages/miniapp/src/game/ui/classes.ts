/**
 * The class names the screens draw with. `screens.ts` puts them on the DOM and `css.ts` writes the rules for them,
 * so the two cannot name a class the other lacks.
 */
export const CLASS = {
  screen: 'sv-game-screen',
  card: 'sv-game-card',
  title: 'sv-game-title',
  body: 'sv-game-body',
  subtitle: 'sv-game-subtitle',
  score: 'sv-game-score',
  scoreLabel: 'sv-game-score-label',
  scoreValue: 'sv-game-score-value',
  best: 'sv-game-best',
  reward: 'sv-game-reward',
  hint: 'sv-game-hint',
  stats: 'sv-game-stats',
  actions: 'sv-game-actions',
  button: 'sv-game-button',
  primary: 'sv-game-button-primary',
  secondary: 'sv-game-button-secondary',
} as const;
