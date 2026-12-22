'use client';

import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { type EditRegion, MIN_REGION_SIDE } from '@shirt-design/shared';

type Point = [number, number];

/** How near a corner a press takes hold of it, in screen pixels: wide enough for a finger. */
const CORNER_REACH = 22;

const clamp = (value: number, max = 1) => Math.min(max, Math.max(0, value));
const round = (value: number) => Math.round(value * 1e4) / 1e4;

const corners = ({ x, y, width, height }: EditRegion): Point[] => [
  [x, y],
  [x + width, y],
  [x + width, y + height],
  [x, y + height],
];

const boxBetween = ([ax, ay]: Point, [bx, by]: Point): EditRegion => ({
  x: Math.min(ax, bx),
  y: Math.min(ay, by),
  width: Math.abs(ax - bx),
  height: Math.abs(ay - by),
});

const largeEnough = ({ width, height }: EditRegion) =>
  width >= MIN_REGION_SIDE && height >= MIN_REGION_SIDE;

/** A corner that follows the pointer while the opposite one stays, or the whole box moving. */
type Drag = { from: Point } | { grip: Point; box: EditRegion };

/**
 * Lies over an image shown with `object-contain` and takes the box to change: drag to draw it, drag
 * inside to move it, drag a corner to resize it. The picture's own size is the coordinate system,
 * so the box fits it at any screen size.
 */
export function RegionPicker({
  src,
  region,
  onChange,
}: {
  src: string;
  region: EditRegion | null;
  onChange: (region: EditRegion) => void;
}) {
  const [picture, setPicture] = useState<{ width: number; height: number } | null>(null);
  const [draft, setDraft] = useState<EditRegion | null>(null);
  // Moves can come faster than React draws, so the drag and its newest box are kept here too.
  const drag = useRef<Drag | null>(null);
  const newest = useRef<EditRegion | null>(null);
  const surface = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setPicture({ width: image.naturalWidth, height: image.naturalHeight });
    image.src = src;
    return () => {
      image.onload = null;
    };
  }, [src]);

  // On a phone the button is below the image, so bring the image back into view.
  useEffect(() => {
    if (picture) surface.current?.scrollIntoView({ block: 'nearest' });
  }, [picture]);

  if (!picture) return null;
  const { width, height } = picture;

  /** The pointer as shares of the picture, and the screen pixels one picture pixel takes. */
  function read(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM()!;
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const point: Point = [clamp(at.x / width), clamp(at.y / height)];
    return { point, scale: matrix.a };
  }

  function start(event: PointerEvent<SVGSVGElement>) {
    if (event.button !== 0 || drag.current) return;
    const { point, scale } = read(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { from: point };
    if (!region) return;

    const inside =
      point[0] >= region.x &&
      point[0] <= region.x + region.width &&
      point[1] >= region.y &&
      point[1] <= region.y + region.height;
    const shortSide = Math.min(region.width * width, region.height * height) * scale;
    // The corners of a small box leave room in its middle to move it.
    const reach = inside ? Math.min(CORNER_REACH, shortSide / 3) : CORNER_REACH;
    const held = corners(region).findIndex(
      ([x, y]) => Math.hypot((x - point[0]) * width, (y - point[1]) * height) * scale <= reach,
    );
    if (held >= 0) drag.current = { from: corners(region)[(held + 2) % 4] };
    else if (inside) drag.current = { grip: point, box: region };
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const held = drag.current;
    if (!held) return;
    const { point } = read(event);
    newest.current =
      'from' in held
        ? boxBetween(held.from, point)
        : {
            ...held.box,
            x: clamp(held.box.x + point[0] - held.grip[0], 1 - held.box.width),
            y: clamp(held.box.y + point[1] - held.grip[1], 1 - held.box.height),
          };
    setDraft(newest.current);
  }

  function end() {
    const box = newest.current;
    drag.current = null;
    newest.current = null;
    setDraft(null);
    // A press without a real drag leaves the box as it was.
    if (!box || !largeEnough(box)) return;
    onChange({
      x: round(box.x),
      y: round(box.y),
      width: round(box.width),
      height: round(box.height),
    });
  }

  const shown = draft ?? region;
  const box = shown && {
    x: shown.x * width,
    y: shown.y * height,
    width: shown.width * width,
    height: shown.height * height,
  };

  return (
    <svg
      ref={surface}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Khung chọn chỗ cần sửa trên ảnh"
      data-testid="region-picker"
      className="absolute inset-0 size-full cursor-crosshair scroll-my-20 touch-none select-none"
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {box && (
        <>
          {/* What stays as it is goes dark. */}
          <path
            d={`M0 0H${width}V${height}H0Z M${box.x} ${box.y}h${box.width}v${box.height}h${-box.width}Z`}
            fillRule="evenodd"
            className="fill-foreground/50"
          />
          {/* A dark line under the white one keeps the box visible on a shirt of any colour. */}
          {['stroke-foreground [stroke-width:4px]', 'stroke-white [stroke-width:2px]'].map(
            (line) => (
              <rect
                key={line}
                {...box}
                fill="transparent"
                vectorEffect="non-scaling-stroke"
                className={`cursor-move ${line}`}
              />
            ),
          )}
          {/* A line without length and with round ends is a dot of the same size on any screen. */}
          {corners(shown).map(([x, y], index) =>
            ['stroke-foreground [stroke-width:16px]', 'stroke-white [stroke-width:12px]'].map(
              (dot) => (
                <path
                  key={`${index} ${dot}`}
                  d={`M${x * width} ${y * height}h0.01`}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  className={`${index % 2 ? 'cursor-nesw-resize' : 'cursor-nwse-resize'} ${dot}`}
                />
              ),
            ),
          )}
        </>
      )}
    </svg>
  );
}

/** How to draw the box, as a small moving picture with words, and a button to take it away. */
export function RegionGuide({
  region,
  disabled,
  clearLabel,
  onClear,
}: {
  region: EditRegion | null;
  disabled: boolean;
  clearLabel: string;
  onClear: () => void;
}) {
  return (
    <div className="mt-2 flex items-center gap-3.5 rounded-lg border border-border p-3">
      <svg
        viewBox="0 0 96 74"
        aria-hidden="true"
        className="w-28 shrink-0 rounded-xs bg-surface-stone"
      >
        <path
          d="M34 8 L20 14 L10 30 L22 36 L25 32 V68 H71 V32 L74 36 L86 30 L76 14 L62 8 Q48 18 34 8 Z"
          className="fill-background stroke-border"
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
        <text x={48} y={49} textAnchor="middle" className="fill-foreground text-[28px] font-bold">
          7
        </text>
        <rect
          x={34}
          y={22}
          width={28}
          height={34}
          vectorEffect="non-scaling-stroke"
          strokeWidth={2}
          className="origin-top-left fill-signal/20 stroke-signal [transform-box:fill-box] motion-safe:animate-[region-box_3s_ease-in-out_infinite]"
        />
        <path
          d="M62 56 v13 l3.5 -3 l2.5 5.5 l3 -1.4 l-2.5 -5.4 h4.6 Z"
          className="fill-foreground stroke-white motion-safe:animate-[region-pointer_3s_ease-in-out_infinite]"
          strokeWidth={1}
          strokeLinejoin="round"
        />
      </svg>
      <div className="min-w-0">
        <p role="status" className="text-sm leading-relaxed">
          {region
            ? 'AI chỉ sửa trong khung. Kéo khung để di chuyển, kéo góc để đổi cỡ.'
            : 'Kéo trên ảnh, từ góc này sang góc kia, để vẽ khung quanh chỗ cần sửa.'}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-2"
          disabled={disabled}
          onClick={onClear}
        >
          {clearLabel}
        </Button>
      </div>
    </div>
  );
}
