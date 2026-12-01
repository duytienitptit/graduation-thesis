'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { apiUrl } from '@/lib/api';
import { cn } from '@/lib/utils';

export function Heading({
  title,
  text,
  children,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {text && <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">{text}</p>}
      </div>
      {children}
    </div>
  );
}

/** Focus-trapped modal built on Base UI Dialog; closes on Escape or backdrop click. */
export function Modal({
  title,
  children,
  close,
  className,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  className?: string;
}) {
  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close();
      }}
    >
      <DialogContent onCloseClick={close} className={className}>
        <DialogHeader>
          <DialogTitle className="font-medium">{title}</DialogTitle>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

const STUDIO_PLATES = [
  {
    primaryId: 'printed-class-emblem',
    secondaryId: 'printed-minimal-line',
  },
  {
    primaryId: 'football-diagonal-sash',
    secondaryId: 'football-modern-gradient',
  },
  {
    primaryId: 'volleyball-short-classic',
    secondaryId: 'volleyball-wave',
  },
] as const;

const indexForShirt = (variant: number, shirtType?: string) => {
  if (shirtType === 'PRINTED') return 0;
  if (shirtType === 'FOOTBALL') return 1;
  if (shirtType === 'VOLLEYBALL') return 2;
  return Math.abs(variant) % 3;
};

/** Seamless #F2F2EE studio garment plate with optional secondary-look hover crossfade. */
export function ShirtArt({
  variant = 0,
  shirtType,
  src,
  templateId,
  hoverTemplateId,
  className,
}: {
  variant?: number;
  shirtType?: string;
  src?: string;
  templateId?: string;
  hoverTemplateId?: string;
  className?: string;
}) {
  const plateIndex = indexForShirt(variant, shirtType);
  const preset = STUDIO_PLATES[plateIndex];
  const mainId = templateId ?? preset.primaryId;
  const mainSrc = src ?? `${apiUrl}/design/templates/${mainId}/image`;
  const altId = hoverTemplateId ?? (src || templateId ? undefined : preset.secondaryId);

  const [mainFailed, setMainFailed] = useState(false);
  const [altFailed, setAltFailed] = useState(false);

  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative aspect-square w-full overflow-hidden bg-surface-stone select-none',
        className,
      )}
    >
      {!mainFailed ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- served from API or public studio assets */}
          <img
            src={mainSrc}
            alt=""
            onError={() => setMainFailed(true)}
            className="size-full object-cover transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:scale-[1.025]"
          />
          {altId && !altFailed && (
            // eslint-disable-next-line @next/next/no-img-element -- secondary colorway on hover
            <img
              src={`${apiUrl}/design/templates/${altId}/image`}
              alt=""
              onError={() => setAltFailed(true)}
              className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-[opacity,transform] duration-300 ease-[var(--ease-out-expo)] group-hover:scale-[1.025] group-hover:opacity-100"
            />
          )}
        </>
      ) : (
        <div className="flex size-full items-center justify-center">
          <TechnicalGarmentSvg index={plateIndex} />
        </div>
      )}
    </div>
  );
}

function TechnicalGarmentSvg({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 240 280"
      fill="none"
      className="size-[78%] text-foreground transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:scale-[1.03]"
    >
      <defs>
        <pattern id={`hatch-${index}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1" />
        </pattern>
      </defs>

      {index === 0 && (
        <>
          <path
            d="M78 44L99 36C106 50 134 50 141 36L162 44L204 78L182 108L162 94V234H78V94L58 108L36 78L78 44Z"
            fill="#ffffff"
            fillOpacity="0.82"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M99 36C106 56 134 56 141 36" stroke="currentColor" strokeWidth="1.75" />
          <rect x="96" y="88" width="48" height="58" stroke="currentColor" strokeWidth="1.5" fill={`url(#hatch-${index})`} />
        </>
      )}

      {index === 1 && (
        <>
          <path
            d="M76 44L98 35L120 58L142 35L164 44L206 80L183 110L163 95V234H77V95L57 110L34 80L76 44Z"
            fill="#ffffff"
            fillOpacity="0.82"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M94 37L120 64L146 37" stroke="currentColor" strokeWidth="2" />
          <rect x="104" y="64" width="32" height="160" fill={`url(#hatch-${index})`} />
        </>
      )}

      {index === 2 && (
        <>
          <path
            d="M86 38L102 34C108 52 132 52 138 34L154 38C152 68 158 88 166 102V236H74V102C82 88 88 68 86 38Z"
            fill="#ffffff"
            fillOpacity="0.82"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M102 34C108 56 132 56 138 34" stroke="currentColor" strokeWidth="2" />
          <rect x="74" y="102" width="10" height="134" fill={`url(#hatch-${index})`} />
          <rect x="156" y="102" width="10" height="134" fill={`url(#hatch-${index})`} />
        </>
      )}
    </svg>
  );
}

const MODEL_ASSETS: Record<string, { base: string; mask: string }> = {
  PRINTED: { base: '/demo/model-printed.webp', mask: '/demo/mask-printed.webp' },
  FOOTBALL: { base: '/demo/model-football.webp', mask: '/demo/mask-football.webp' },
  VOLLEYBALL: { base: '/demo/model-volleyball.webp', mask: '/demo/mask-volleyball.webp' },
};

interface CachedModelBuffer {
  size: number;
  rgba: Uint8ClampedArray;
  alpha: Uint8Array;
}

const modelBufferCache = new Map<string, Promise<CachedModelBuffer>>();

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

function loadModelBuffer(key: string): Promise<CachedModelBuffer> {
  const existing = modelBufferCache.get(key);
  if (existing) return existing;
  const asset = MODEL_ASSETS[key] ?? MODEL_ASSETS.PRINTED;
  const promise = Promise.all([loadImageElement(asset.base), loadImageElement(asset.mask)]).then(
    ([baseImg, maskImg]) => {
      const size = 512;
      const scratch = document.createElement('canvas');
      scratch.width = size;
      scratch.height = size;
      const ctx = scratch.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas unavailable');

      ctx.drawImage(baseImg, 0, 0, size, size);
      const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, size, size).data);

      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(maskImg, 0, 0, size, size);
      const maskData = ctx.getImageData(0, 0, size, size).data;
      const alpha = new Uint8Array(size * size);
      for (let i = 0; i < alpha.length; i++) {
        alpha[i] = maskData[i * 4];
      }
      return { size, rgba, alpha };
    },
  );
  modelBufferCache.set(key, promise);
  return promise;
}

function parseByte(hexPair: string): number {
  const n = Number.parseInt(hexPair, 16);
  return Number.isNaN(n) ? 255 : n;
}

function parseHexColour(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseByte(clean[0] + clean[0]),
      parseByte(clean[1] + clean[1]),
      parseByte(clean[2] + clean[2]),
    ];
  }
  return [
    parseByte(clean.slice(0, 2)),
    parseByte(clean.slice(2, 4)),
    parseByte(clean.slice(4, 6)),
  ];
}

/**
 * Live studio model preview whose shirt fabric dynamically recolors to `colourHex`
 * while preserving natural folds, collar ribs, skin, shorts, and #F2F2EE stone ground.
 */
export function ColouredShirtPreview({
  shirtType,
  colourHex,
  templateSrc,
  compact = false,
  className,
}: {
  shirtType?: string;
  colourHex?: string;
  templateSrc?: string;
  compact?: boolean;
  className?: string;
}) {
  const key = shirtType && shirtType in MODEL_ASSETS ? shirtType : 'PRINTED';
  const asset = MODEL_ASSETS[key];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [templateBroken, setTemplateBroken] = useState(false);
  const [showTemplateFull, setShowTemplateFull] = useState(false);

  // Whenever the user picks a different colour swatch, always show the live recolored shirt.
  useEffect(() => {
    setShowTemplateFull(false);
  }, [colourHex]);

  useEffect(() => {
    let active = true;
    loadModelBuffer(key)
      .then((buffer) => {
        if (!active || !canvasRef.current) return;
        const canvas = canvasRef.current;
        if (canvas.width !== buffer.size) {
          canvas.width = buffer.size;
          canvas.height = buffer.size;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const [tr, tg, tb] = parseHexColour(colourHex ?? '#ffffff');
        const targetLum = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255;
        const maxC = Math.max(tr, tg, tb);
        const minC = Math.min(tr, tg, tb);

        const out = ctx.createImageData(buffer.size, buffer.size);
        const dst = out.data;
        const src = buffer.rgba;
        const mask = buffer.alpha;

        if (targetLum > 0.95 && maxC - minC < 12) {
          dst.set(src);
        } else {
          const lift = Math.max(0, (0.14 - targetLum) / 0.14) * 24;
          const baseR = tr + lift * 0.95;
          const baseG = tg + lift * 0.95;
          const baseB = tb + lift * 1.02;
          const gamma = targetLum < 0.35 ? 1.18 : 1.06;
          const sheenStrength = (1 - targetLum) * 34;

          for (let i = 0; i < mask.length; i++) {
            const p = i * 4;
            const aByte = mask[i];
            if (aByte === 0) {
              dst[p] = src[p];
              dst[p + 1] = src[p + 1];
              dst[p + 2] = src[p + 2];
              dst[p + 3] = 255;
              continue;
            }
            const r = src[p];
            const g = src[p + 1];
            const b = src[p + 2];
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            const shade = Math.min(1.12, lum / 0.91);
            const factor = Math.pow(shade, gamma);
            const sheen = Math.min(0.3, Math.max(0, shade - 0.82)) * sheenStrength;

            const cr = Math.min(255, baseR * factor + sheen);
            const cg = Math.min(255, baseG * factor + sheen);
            const cb = Math.min(255, baseB * factor + sheen);

            if (aByte === 255) {
              dst[p] = cr;
              dst[p + 1] = cg;
              dst[p + 2] = cb;
            } else {
              const a = aByte / 255;
              const inv = 1 - a;
              dst[p] = r * inv + cr * a;
              dst[p + 1] = g * inv + cg * a;
              dst[p + 2] = b * inv + cb * a;
            }
            dst[p + 3] = 255;
          }
        }
        ctx.putImageData(out, 0, 0);
        setReady(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [key, colourHex]);

  const hasTemplateThumb = Boolean(templateSrc) && !templateBroken && !compact;

  return (
    <div
      className={cn(
        'relative aspect-square w-full overflow-hidden bg-surface-stone select-none',
        className,
      )}
    >
      {failed ? (
        <ShirtArt src={templateSrc} shirtType={shirtType} />
      ) : (
        <>
          {!ready && (
            // eslint-disable-next-line @next/next/no-img-element -- immediate fallback before canvas paints
            <img src={asset.base} alt="" aria-hidden="true" className="size-full object-cover" />
          )}
          <canvas
            ref={canvasRef}
            aria-hidden="true"
            className={cn('size-full object-cover', !ready && 'sr-only')}
          />
          {hasTemplateThumb && showTemplateFull && (
            // eslint-disable-next-line @next/next/no-img-element -- full template artwork toggle
            <img
              src={templateSrc}
              alt=""
              aria-hidden="true"
              onError={() => setTemplateBroken(true)}
              className="absolute inset-0 size-full bg-surface-stone object-cover"
            />
          )}
          {hasTemplateThumb && (
            <button
              type="button"
              onClick={() => setShowTemplateFull((prev) => !prev)}
              aria-label={showTemplateFull ? 'Xem màu áo trên người mẫu' : 'Xem mẫu họa tiết gốc'}
              title={showTemplateFull ? 'Xem màu áo trên người mẫu' : 'Xem mẫu họa tiết gốc'}
              className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-sm border border-border-strong bg-background/95 p-1 text-xs font-medium text-foreground shadow-[var(--shadow-sm)] transition-colors hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- mini artwork reference */}
              <img
                src={templateSrc}
                alt=""
                aria-hidden="true"
                onError={() => setTemplateBroken(true)}
                className="size-9 rounded-xs bg-surface-stone object-cover"
              />
              <span className="pr-1.5">{showTemplateFull ? 'Xem màu áo' : 'Mẫu gốc'}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
