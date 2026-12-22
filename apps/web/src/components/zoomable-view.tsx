'use client';

import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { Modal } from '@/components/common';
import { HoverZoom } from '@/components/kit/hover-zoom';
import { cn } from '@/lib/utils';

/** Where in the frame the visitor pointed, from 0 to 1 on each side. */
type Point = { x: number; y: number };

const CENTRE: Point = { x: 0.5, y: 0.5 };

/**
 * A picture of one side of the shirt that fills its frame. The mouse zooms it in place, and a press
 * opens it large, where another press shows it at 2 times: the only way to see detail on a phone.
 */
export function ZoomableView({ src, label }: { src: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Phóng to ${label.toLowerCase()}`}
        onClick={() => setOpen(true)}
        className="block size-full cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <HoverZoom className="size-full">
          {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
          <img src={src} alt={label} className="size-full object-contain" />
        </HoverZoom>
      </button>
      {open && (
        <Modal title={label} close={() => setOpen(false)} className="max-w-3xl">
          <LargePicture src={src} label={label} />
        </Modal>
      )}
    </>
  );
}

function LargePicture({ src, label }: { src: string; label: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [point, setPoint] = useState<Point | null>(null);

  function scrollTo({ x, y }: Point) {
    const box = frame.current;
    if (!box) return;
    box.scrollLeft = x * (box.scrollWidth - box.clientWidth);
    box.scrollTop = y * (box.scrollHeight - box.clientHeight);
  }

  // The place pressed stays under the pointer once the picture has grown.
  useLayoutEffect(() => {
    if (point) scrollTo(point);
  }, [point]);

  function pointed(event: MouseEvent): Point {
    const box = frame.current!.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) / box.width,
      y: (event.clientY - box.top) / box.height,
    };
  }

  return (
    <div className="mx-auto w-full max-w-[70dvh]">
      <div
        ref={frame}
        data-testid="large-view"
        className="aspect-square overflow-auto overscroll-contain rounded-sm bg-surface-stone"
        // A finger drags the picture by scrolling; a mouse only has to move.
        onPointerMove={(event) => {
          if (point && event.pointerType === 'mouse') scrollTo(pointed(event));
        }}
      >
        <button
          type="button"
          aria-pressed={!!point}
          aria-label={`Phóng to 2 lần ${label.toLowerCase()}`}
          // A press from the keyboard has no position.
          onClick={(event) => setPoint(point ? null : event.detail ? pointed(event) : CENTRE)}
          className={cn(
            'block aspect-square outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
            point ? 'w-[200%] cursor-zoom-out' : 'w-full cursor-zoom-in',
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
          <img src={src} alt="" className="size-full object-contain" />
        </button>
      </div>
      <p className="mt-3 text-center text-sm text-muted-foreground">
        {point ? 'Bấm lần nữa để thu nhỏ.' : 'Bấm vào chỗ cần xem kỹ để phóng to thêm.'}
      </p>
    </div>
  );
}
