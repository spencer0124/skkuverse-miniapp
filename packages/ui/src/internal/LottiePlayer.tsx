import React, { useEffect, useRef } from 'react';
import { useLottieData } from './useLottieData';

/**
 * Lottie renderer, loaded on demand.
 *
 * The player is `lottie-web`'s light build, the SVG renderer without the
 * expressions engine. The full build evaluates each expression with `eval`,
 * which the page CSP refuses and spec rule T1 fails in any built script, so a
 * page that bundles it cannot ship. An expression in an animation is ignored
 * and its property keeps its keyframed value.
 *
 * The player is a few hundred kilobytes, and almost every page that shows a
 * toast shows one without an animation. The dynamic import keeps it in its own
 * chunk, fetched the first time something actually renders a Lottie.
 *
 * Renders nothing until the animation has arrived, and nothing at all if it
 * fails to load.
 */
const loadPlayer = () => import('lottie-web/build/player/lottie_light');

export interface LottiePlayerProps {
  /** URL of a Lottie JSON animation. */
  src: string;
  size?: number;
  /** @default true */
  loop?: boolean;
}

export function LottiePlayer({ src, size = 24, loop = true }: LottiePlayerProps) {
  const animationData = useLottieData(src);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (animationData === undefined || element === null) return;

    let active = true;
    let destroy: (() => void) | undefined;
    loadPlayer().then(({ default: lottie }) => {
      if (!active) return;
      const animation = lottie.loadAnimation({ container: element, renderer: 'svg', loop, autoplay: true, animationData });
      destroy = () => animation.destroy();
    });
    return () => {
      active = false;
      destroy?.();
    };
  }, [animationData, loop]);

  if (animationData === undefined) return null;

  return <div ref={container} aria-hidden style={{ width: size, height: size, flexShrink: 0 }} />;
}

export default LottiePlayer;
