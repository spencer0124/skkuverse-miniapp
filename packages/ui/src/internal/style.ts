import type { CSSProperties } from 'react';

export type Style = CSSProperties | false | null | undefined;

/**
 * Flatten and merge styles, later entries winning.
 */
export function mergeStyles(...styles: (Style | Style[])[]): CSSProperties {
  const out: CSSProperties = {};
  for (const entry of styles) {
    if (!entry) continue;
    if (Array.isArray(entry)) {
      Object.assign(out, mergeStyles(...entry));
    } else {
      Object.assign(out, entry);
    }
  }
  return out;
}

export const HAIRLINE = 1;

export const TRANSPARENT_INPUT_OVERLAY: CSSProperties = {
  position: 'absolute',
  opacity: 0,
  width: '100%',
  height: '100%',
  margin: 0,
  cursor: 'inherit',
};

/**
 * Clamp text to a fixed number of lines, the CSS equivalent of React Native's
 * `numberOfLines`. Returns nothing when unset, so callers can spread it
 * unconditionally.
 */
export function lineClamp(numberOfLines?: number): CSSProperties {
  if (!numberOfLines) return {};
  if (numberOfLines === 1) {
    return { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  }
  return {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: numberOfLines,
    overflow: 'hidden',
  };
}

export function toBoxShadow(
  color: string,
  offsetX: number,
  offsetY: number,
  blurRadius: number,
  opacity: number,
): string {
  return `${offsetX}px ${offsetY}px ${blurRadius}px ${shadowColor(color, opacity)}`;
}

const RGB_FUNCTION = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

const HEX_WITH_ALPHA = /^#(?:[\da-f]{4}|[\da-f]{8})$/i;

function shadowColor(color: string, opacity: number): string {
  if (HEX_WITH_ALPHA.test(color)) {
    const hex = color.length === 5 ? `#${[...color.slice(1)].map((digit) => digit.repeat(2)).join('')}` : color;
    const alpha = Math.round((parseInt(hex.slice(7), 16) / 255) * 100) / 100;
    return withAlpha(hex, alpha * opacity);
  }
  const rgb = RGB_FUNCTION.exec(color);
  if (!rgb) return withAlpha(color, opacity);
  const [, r, g, b, alpha = '1'] = rgb;
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha) * opacity})`;
}

/** Apply an alpha to a `#RGB` or `#RRGGBB` colour. Non-hex input is returned unchanged. */
export function withAlpha(color: string, alpha: number): string {
  if (!color.startsWith('#')) return color;
  const h = color.slice(1);
  const expand = (s: string) => parseInt(s.length === 1 ? s.repeat(2) : s, 16);
  const [r, g, b] =
    h.length === 3
      ? [expand(h.slice(0, 1)), expand(h.slice(1, 2)), expand(h.slice(2, 3))]
      : [expand(h.slice(0, 2)), expand(h.slice(2, 4)), expand(h.slice(4, 6))];
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
