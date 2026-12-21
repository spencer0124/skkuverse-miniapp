import React, { forwardRef, useCallback, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { useAdaptive } from '../../core/AdaptiveColorProvider';
import { mergeStyles, type Style } from '../../internal/style';
import { TRANSITION } from '../../internal/keyframes';

export type IconButtonVariant = 'fill' | 'clear' | 'border';

const tossIconCdnUrl = (name: string) => `https://static.toss.im/icons/svg/${name}.svg`;

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'color'> {
  'aria-label': string;
  icon?: ReactNode;
  /** Icon URL. Mutually exclusive with `name` and `icon`. */
  src?: string;
  /** Name of an icon on Toss's icon CDN. Mutually exclusive with `src` and `icon`. */
  name?: string;
  /** @default 'clear' */
  variant?: IconButtonVariant;
  /** Applies to monotype icons only. */
  color?: string;
  /** @default adaptive.greyOpacity200 */
  bgColor?: string;
  /** @default 24 */
  iconSize?: number;
  disabled?: boolean;
  style?: Style;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, src, name, iconSize = 24, variant = 'clear', color, bgColor, disabled = false, style, ...rest },
  ref,
) {
  const adaptive = useAdaptive();
  const [pressed, setPressed] = useState(false);
  const containerSize = iconSize + iconSize * 0.5;
  const iconSrc = src ?? (name ? tossIconCdnUrl(name) : undefined);

  const press = useCallback(() => { if (!disabled) setPressed(true); }, [disabled]);
  const release = useCallback(() => setPressed(false), []);

  const variantStyle: CSSProperties =
    variant === 'fill'
      ? { backgroundColor: bgColor ?? adaptive.greyOpacity200 }
      : variant === 'border'
        ? { border: `1px solid ${bgColor ?? adaptive.grey200}`, backgroundColor: 'transparent' }
        : {};

  return (
    <button
      ref={ref}
      type={rest.type ?? 'button'}
      disabled={disabled}
      onPointerDown={press}
      onPointerUp={release}
      onPointerLeave={release}
      style={mergeStyles(
        { background: 'none', border: 'none', padding: 0, cursor: disabled ? 'default' : 'pointer' },
        style,
      )}
      {...rest}
    >
      <span
        style={mergeStyles(
          { display: 'flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' },
          { width: containerSize, height: containerSize, borderRadius: containerSize / 2, color },
          variantStyle,
          { opacity: disabled ? 0.38 : 1 },
          { transform: `scale(${pressed ? 0.9 : 1})`, transition: `transform ${TRANSITION.rapid}` },
        )}
      >
        {icon ?? (iconSrc ? <img src={iconSrc} alt="" width={iconSize} height={iconSize} /> : null)}
      </span>
    </button>
  );
});

export default IconButton;
