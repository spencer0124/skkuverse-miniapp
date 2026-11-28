import { SdsColors, SdsRadius, SdsSpacing, SdsTypo, type SdsTextStyle } from '@skkuverse/tokens';
import { CLASS } from './classes';

const text = (style: SdsTextStyle, weight: string = style.fontWeight) =>
  `font-size: ${style.fontSize}px; line-height: ${style.lineHeight}px; font-weight: ${weight};`;

/**
 * The screen's z-index: the largest a browser takes. A game's canvas and HUD stack as they please, and the screen is a
 * modal that nothing the page draws may cover. A larger value cannot exist, so a page cannot out-stack it, and it
 * comes after the page in the DOM, so an equal one still loses to it.
 */
const TOP_LAYER = 2_147_483_647;

/** The target a button must be at least as tall as, in px (WCAG 2.5.8 asks 24, Apple and Material ask 44 and 48). */
const TOUCH_TARGET = 48;

/**
 * The stylesheet of the screens in `screens.ts`, with every size, radius, color and text style read from the design
 * tokens. `build` writes it to `dist/game/ui/style.css`, which `@skkuverse/miniapp/game/ui/style.css` names.
 *
 * WHY: a file, not a `<style>` the entry injects. The game headers (`default-src 'self'`) refuse an inline style, and
 * the build check refuses one in the page, so the stylesheet is something the page imports and its bundler emits.
 * A color a game passes is set as a custom property through the CSSOM, which those headers allow. Motion runs only
 * where `prefers-reduced-motion` is `no-preference`, so a page that asks for none gets none.
 */
export function gameUiCss(): string {
  const { screen, card, title, body, subtitle, score, scoreLabel, scoreValue, best, reward, hint, stats, actions, button, primary, secondary } = CLASS;
  return `.${screen} {
  position: fixed;
  inset: 0;
  z-index: ${TOP_LAYER};
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(var(--sv-inset-top, 0px) + ${SdsSpacing.base}px) calc(var(--sv-inset-right, 0px) + ${SdsSpacing.base}px)
    calc(var(--sv-inset-bottom, 0px) + ${SdsSpacing.base}px) calc(var(--sv-inset-left, 0px) + ${SdsSpacing.base}px);
  background: var(--sv-game-scrim, ${SdsColors.scrim});
  color: var(--sv-game-ink, ${SdsColors.grey900});
  font-family: inherit;
  touch-action: manipulation;
}

.${screen}[hidden] {
  display: none;
}

.${card} {
  box-sizing: border-box;
  width: 100%;
  max-width: 340px;
  max-height: 100%;
  overflow-y: auto;
  padding: ${SdsSpacing.xl}px ${SdsSpacing.lg}px ${SdsSpacing.lg}px;
  border-radius: ${SdsRadius.xl}px;
  background: var(--sv-game-fill, ${SdsColors.background});
  text-align: center;
}

.${title} {
  margin: 0;
  ${text(SdsTypo.t3)}
}

.${body} {
  margin-top: ${SdsSpacing.sm}px;
}

.${body} > * + * {
  margin-top: ${SdsSpacing.md}px;
}

.${subtitle},
.${best},
.${hint},
.${scoreLabel} {
  margin: 0;
  color: var(--sv-game-soft-ink, ${SdsColors.grey600});
}

.${reward} {
  margin: 0;
  ${text(SdsTypo.t6)}
}

.${reward} + .${hint} {
  margin-top: ${SdsSpacing.xs}px;
}

.${reward} + .${hint}:empty {
  margin-top: 0;
}

.${subtitle} {
  ${text(SdsTypo.t6)}
}

.${best},
.${hint},
.${scoreLabel},
.${stats} dt {
  ${text(SdsTypo.t7)}
}

.${score} {
  display: flex;
  flex-direction: column;
  margin: 0;
}

.${scoreValue} {
  ${text(SdsTypo.t1)}
  font-variant-numeric: tabular-nums;
}

.${stats} {
  display: grid;
  gap: ${SdsSpacing.xs}px;
  margin-bottom: 0;
}

.${stats} > div {
  display: flex;
  justify-content: space-between;
  gap: ${SdsSpacing.base}px;
}

.${stats} dt {
  color: var(--sv-game-soft-ink, ${SdsColors.grey600});
}

.${stats} dd {
  margin: 0;
  ${text(SdsTypo.t6, '600')}
  font-variant-numeric: tabular-nums;
}

.${actions} {
  display: grid;
  gap: ${SdsSpacing.sm}px;
  margin-top: ${SdsSpacing.xl}px;
}

.${button} {
  box-sizing: border-box;
  min-height: ${TOUCH_TARGET}px;
  padding: 0 ${SdsSpacing.base}px;
  border: 0;
  border-radius: ${SdsRadius.md}px;
  font-family: inherit;
  ${text(SdsTypo.t5, '700')}
  cursor: pointer;
}

.${primary} {
  background: var(--sv-game-accent, ${SdsColors.brandDark});
  color: var(--sv-game-accent-ink, ${SdsColors.background});
}

.${secondary} {
  background: transparent;
  box-shadow: inset 0 0 0 2px var(--sv-game-soft-ink, ${SdsColors.grey600});
  color: var(--sv-game-ink, ${SdsColors.grey900});
}

@supports (background: color-mix(in srgb, red, blue)) {
  .${secondary} {
    background: color-mix(in srgb, var(--sv-game-ink, ${SdsColors.grey900}) 8%, transparent);
    box-shadow: none;
  }
}

.${button}:disabled {
  opacity: 0.45;
  cursor: default;
}

.${button}:focus-visible {
  outline: 3px solid ${SdsColors.blue500};
  outline-offset: 2px;
}

@media (prefers-reduced-motion: no-preference) {
  .${screen} {
    animation: sv-game-fade 180ms ease-out;
  }

  .${card} {
    animation: sv-game-rise 240ms ease-out;
  }

  .${button} {
    transition: transform 120ms ease-out;
  }

  .${button}:not(:disabled):active {
    transform: scale(0.98);
  }

  @keyframes sv-game-fade {
    from {
      opacity: 0;
    }
  }

  @keyframes sv-game-rise {
    from {
      transform: translateY(${SdsSpacing.xl}px);
    }
  }
}
`;
}
