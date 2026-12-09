import { useCallback, useEffect, useRef } from 'react';

/**
 * For a bar fixed to the bottom of the screen: keeps its height in the `--bottom-bar` CSS variable,
 * so the toast sits above it instead of covering its buttons. Pass the result as the bar's `ref`;
 * it follows the bar when it appears later or goes away.
 */
export function useBottomBar<T extends HTMLElement>() {
  const observer = useRef<ResizeObserver | null>(null);
  const stop = useCallback(() => {
    observer.current?.disconnect();
    observer.current = null;
    document.documentElement.style.removeProperty('--bottom-bar');
  }, []);
  useEffect(() => stop, [stop]);
  return useCallback(
    (bar: T | null) => {
      stop();
      if (!bar) return;
      const root = document.documentElement;
      observer.current = new ResizeObserver(() =>
        root.style.setProperty('--bottom-bar', `${bar.offsetHeight}px`),
      );
      observer.current.observe(bar);
    },
    [stop],
  );
}
