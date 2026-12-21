'use client';

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Kit pictures are 750 px wide; more than this looks blurred. */
const ZOOM = 2;

/**
 * Zooms the part of a picture under the mouse and follows it, inside the picture's own frame, so
 * nothing around it moves. Only for a mouse: a finger scrolls the page, and the picture still opens
 * large on press. Off when the visitor asks for less motion.
 */
export function HoverZoom({ children, className }: { children: ReactNode; className?: string }) {
  const picture = useRef<HTMLSpanElement>(null);

  function follow(event: PointerEvent<HTMLSpanElement>) {
    const style = picture.current?.style;
    if (!style || event.pointerType !== 'mouse') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frame = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - frame.left) / frame.width) * 100;
    const y = ((event.clientY - frame.top) / frame.height) * 100;
    style.transformOrigin = `${x}% ${y}%`;
    style.transform = `scale(${ZOOM})`;
  }

  return (
    <span
      data-testid="hover-zoom"
      className={cn('block w-full overflow-hidden', className)}
      onPointerEnter={follow}
      onPointerMove={follow}
      onPointerLeave={() => picture.current?.style.removeProperty('transform')}
    >
      <span
        ref={picture}
        className="flex size-full justify-center transition-transform duration-200 ease-[var(--ease-out-expo)] motion-reduce:transition-none"
      >
        {children}
      </span>
    </span>
  );
}
