import React, { useState, type ReactNode } from 'react';
import { useAdaptive } from '../../core/AdaptiveColorProvider';
import { useTypographyTheme } from '../../core/TypographyProvider';
import { FONT_STACK, fontWeightMap } from '../../foundation/typography';
import { lineClamp, mergeStyles, type Style } from '../../internal/style';
import { TRANSITION } from '../../internal/keyframes';
import type { ParagraphProps } from '../paragraph/Paragraph';

export type ListRowVerticalPadding = 'none' | 'small' | 'medium' | 'large';

export interface ListRowProps {
  left?: ReactNode;
  contents?: ReactNode;
  right?: ReactNode;
  /** Applied automatically when `onClick` is set. */
  withTouchEffect?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  /** @default 'medium' */
  verticalPadding?: ListRowVerticalPadding;
  style?: Style;
}

const paddingY: Record<ListRowVerticalPadding, number> = {
  none: 0,
  small: 8,
  medium: 12,
  large: 16,
};

function ListRowRoot({
  left,
  contents,
  right,
  withTouchEffect,
  onClick,
  disabled = false,
  verticalPadding = 'medium',
  style,
}: ListRowProps) {
  const adaptive = useAdaptive();
  const [pressed, setPressed] = useState(false);
  const interactive = !disabled && (onClick != null || withTouchEffect === true);
  const touch = withTouchEffect ?? onClick != null;

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      onClick={disabled ? undefined : onClick}
      onKeyDown={(e) => {
        if (!onClick || disabled) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }
      }}
      onPointerDown={() => interactive && touch && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      style={mergeStyles(
        {
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          paddingTop: paddingY[verticalPadding],
          paddingBottom: paddingY[verticalPadding],
          cursor: onClick && !disabled ? 'pointer' : 'default',
          opacity: disabled ? 0.38 : 1,
          backgroundColor: pressed ? adaptive.grey50 : 'transparent',
          transition: `background-color ${TRANSITION.rapid}`,
        },
        style,
      )}
    >
      {left}
      <div style={{ flex: 1, minWidth: 0 }}>{contents}</div>
      {right}
    </div>
  );
}

/** The style of one line of `ListRow.Texts`. `numberOfLines` above 1 lets the line wrap. */
export type ListRowTextLineProps = Pick<ParagraphProps, 'typography' | 'fontWeight' | 'color' | 'numberOfLines'>;

export interface ListRowTextsProps {
  /** @default 'left' */
  align?: 'left' | 'right';
  /**
   * @deprecated Use `align`, and pass only the lines to show: `Right2RowTypeA` is `align="right"` with `top` and
   * `bottom`. With a `type`, its digit says how many lines show and `Right` aligns them right.
   */
  type?: string;
  top?: ReactNode;
  middle?: ReactNode;
  bottom?: ReactNode;
  topProps?: ListRowTextLineProps;
  middleProps?: ListRowTextLineProps;
  bottomProps?: ListRowTextLineProps;
  marginTop?: number;
}

const TYPE_RE = /^(Right)?(\d)Row/;

function ListRowTexts({ align, type, top, middle, bottom, topProps, middleProps, bottomProps, marginTop }: ListRowTextsProps) {
  const adaptive = useAdaptive();
  const { typography } = useTypographyTheme();
  const legacy = type === undefined ? undefined : TYPE_RE.exec(type);
  const alignRight = (align ?? (legacy?.[1] === 'Right' ? 'right' : 'left')) === 'right';
  const rows = type === undefined ? 3 : Number(legacy?.[2] ?? 1);

  const line = (content: ReactNode, level: 'top' | 'middle' | 'bottom', props: ListRowTextLineProps = {}) => {
    if (content == null) return null;
    const typo = typography[props.typography ?? (level === 'top' ? 'st10' : 't7')];
    return (
      <span
        style={{
          fontFamily: FONT_STACK,
          fontSize: typo.fontSize,
          lineHeight: `${typo.lineHeight}px`,
          fontWeight: fontWeightMap[props.fontWeight ?? (level === 'top' ? 'semibold' : 'regular')],
          color: props.color ?? (level === 'top' ? adaptive.grey900 : adaptive.grey600),
          ...lineClamp(props.numberOfLines ?? 1),
        }}
      >
        {content}
      </span>
    );
  };

  return (
    <span
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: alignRight ? 'flex-end' : 'flex-start',
        textAlign: alignRight ? 'right' : 'left',
        marginTop,
        minWidth: 0,
      }}
    >
      {line(top, 'top', topProps)}
      {rows >= 3 ? line(middle, 'middle', middleProps) : null}
      {rows >= 2 ? line(bottom, 'bottom', bottomProps) : null}
    </span>
  );
}

export interface ListRowAssetIconProps {
  children: ReactNode;
  /** @default 40 */
  size?: number;
  backgroundColor?: string;
}

function ListRowAssetIcon({ children, size = 40, backgroundColor }: ListRowAssetIconProps) {
  const adaptive = useAdaptive();
  return (
    <span
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: backgroundColor ?? adaptive.grey100,
      }}
    >
      {children}
    </span>
  );
}

export const ListRow = Object.assign(ListRowRoot, {
  Texts: ListRowTexts,
  AssetIcon: ListRowAssetIcon,
});

export default ListRow;
