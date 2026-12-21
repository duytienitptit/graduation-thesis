'use client';

import { useEffect, useState } from 'react';
import {
  BACK_NAME_HEIGHT,
  BACK_NUMBER_HEIGHT,
  LOGO_WIDTH,
  TEAM_NAME_HEIGHT,
  TEAM_NAME_MAX,
  TEXT_STYLES,
  type KitPoint,
  type KitZones,
  type NumberStyle,
  type TextStyle,
} from '@shirt-design/shared';
import { templateBackUrl, templateImageUrl, type DesignTemplate } from '@/lib/api';
import { isLongName, printsName, printsNumber, type BackValues } from '@/lib/back-answers';
import { FACES, faceStyle } from '@/lib/lettering';
import type { StudioValues } from '@/lib/studio-answers';
import { cn } from '@/lib/utils';

/** What the customer chose to print. Code places it on the picture, so it shows at once. */
export type KitPrint = Pick<
  StudioValues,
  'logo' | 'logoPosition' | 'logoSize' | 'teamName' | 'teamNameSize' | 'teamNameFont' | 'back'
> & { logoUrl?: string };

interface Metrics {
  /** All in font sizes: text width, height of capitals or digits, and how far they sit off centre. */
  width: number;
  cap: number;
  shift: number;
}

/** Measures a text in its real font, so every style gets the same letter height and centre. */
function useMetrics(text: string, style: TextStyle | NumberStyle): Metrics {
  const [metrics, setMetrics] = useState<Metrics>({
    width: text.length * 0.45,
    cap: 0.86,
    shift: 0,
  });
  useEffect(() => {
    let active = true;
    const { variable, weight, italic } = FACES[style];
    const family = getComputedStyle(document.documentElement).getPropertyValue(variable);
    const font = `${italic ? 'italic ' : ''}${weight} 100px ${family || 'sans-serif'}`;
    const measure = () => {
      const context = document.createElement('canvas').getContext('2d');
      if (!context || !active) return;
      context.font = font;
      const box = context.measureText(/\d/.test(text) ? '0' : 'H');
      const cap = box.actualBoundingBoxAscent / 100;
      const middle = (box.fontBoundingBoxAscent - box.fontBoundingBoxDescent) / 200;
      setMetrics({ width: context.measureText(text).width / 100, cap, shift: cap / 2 - middle });
    };
    measure();
    void document.fonts.load(font, text).then(measure, () => undefined);
    return () => {
      active = false;
    };
  }, [text, style]);
  return metrics;
}

const at = (point: KitPoint) => ({ left: `${point.x * 100}%`, top: `${point.y * 100}%` });

/** Lettering centred on a point, `height` of the chest tall. Sizes follow the picture's width. */
function Lettering({
  text,
  zones,
  point,
  height,
  font = 'block',
  max = TEAM_NAME_MAX,
  className,
}: {
  text: string;
  zones: KitZones;
  point: KitPoint;
  height: number;
  font?: TextStyle | NumberStyle;
  /** Widest it may get, as a fraction of the chest. */
  max?: number;
  className?: string;
}) {
  const { width, cap, shift } = useMetrics(text, font);
  const size = Math.min(height / cap, max / Math.max(width, 0.01)) * zones.chest;
  return (
    <span
      className={cn('absolute leading-none whitespace-nowrap', className)}
      style={{
        ...at(point),
        ...faceStyle(font),
        fontSize: `${size * 100}cqw`,
        color: zones.ink,
        transform: `translate(-50%, calc(-50% + ${shift}em))`,
      }}
    >
      {text}
    </span>
  );
}

/** Splits a long name into two lines of about the same length, between words. */
function twoLines(name: string) {
  const words = name.split(/\s+/);
  let best = [name];
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const longest = (l: string[]) => Math.max(...l.map((line) => line.length));
    if (best.length === 1 || longest(lines) < longest(best)) best = lines;
  }
  return best;
}

/** Name and number on the back: the customer's own, or a sample until they type one. */
function BackPrint({ zones, back }: { zones: KitZones; back?: BackValues }) {
  const choice = back?.choice ?? 'both';
  const name = back?.name.trim() || 'MINH TUẤN';
  const lines = isLongName(name) && back?.nameLines === '2' ? twoLines(name) : [name];
  // A font typed by name cannot be drawn here, so the first style stands in.
  const font = TEXT_STYLES.find((style) => style.label === back?.font)?.value ?? 'block';
  return (
    <>
      {printsName(choice) &&
        lines.map((line, index) => (
          <Lettering
            key={index}
            text={line}
            zones={zones}
            point={{
              x: zones.backName.x,
              y: zones.backName.y + (lines.length === 1 ? 0 : index ? 0.012 : -0.043),
            }}
            height={lines.length === 1 ? BACK_NAME_HEIGHT : BACK_NAME_HEIGHT * 0.8}
            font={font}
          />
        ))}
      {printsNumber(choice) && (
        <Lettering
          text={back?.number || '10'}
          zones={zones}
          point={zones.backNumber}
          height={BACK_NUMBER_HEIGHT}
          font={back?.numberFont}
          max={0.8}
        />
      )}
    </>
  );
}

function LogoMark({ zones, print }: { zones: KitZones; print: KitPrint }) {
  if (print.logo === 'none') return null;
  const centre = print.logoPosition === 'centre-chest';
  const point = centre
    ? { x: 0.5, y: zones.logoLeft.y }
    : print.logoPosition === 'right-chest'
      ? zones.logoRight
      : zones.logoLeft;
  const width = `${LOGO_WIDTH[print.logoSize] * zones.chest * 100}%`;
  return (
    <span
      data-testid="kit-logo"
      className="absolute flex aspect-square -translate-x-1/2 -translate-y-1/2 items-center justify-center"
      style={{ ...at(point), width }}
    >
      {print.logo === 'upload' && print.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={print.logoUrl} alt="Logo của bạn" className="size-full object-contain" />
      ) : (
        <span
          className="flex size-full items-center justify-center rounded-full border border-dashed font-medium"
          style={{ borderColor: zones.ink, color: zones.ink, fontSize: '2.6cqw' }}
        >
          Logo
        </span>
      )}
    </span>
  );
}

/** A plain shield where a team's logo goes, for cards that show a sample print. */
function SampleCrest({ zones }: { zones: KitZones }) {
  return (
    <svg
      viewBox="0 0 24 28"
      className="absolute -translate-x-1/2 -translate-y-1/2"
      style={{ ...at(zones.logoLeft), width: `${LOGO_WIDTH.small * zones.chest * 100}%` }}
      fill="none"
      stroke={zones.ink}
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M12 1.5 22.5 5v9c0 6-4.5 10-10.5 12.500C6 24 1.5 20 1.5 14V5Z" />
      <path
        d="m12 8 1.7 3.6 3.9.5-2.9 2.7.8 3.900L12 16.800l-3.5 1.9.8-3.9-2.9-2.7 3.9-.500Z"
        fill={zones.ink}
        stroke="none"
      />
    </svg>
  );
}

/** One side of a kit in the blank-base frame (3:4), with the customer's print on it. */
export function KitSide({
  template,
  side,
  print,
  sample = false,
  eager = false,
  className,
}: {
  template: DesignTemplate;
  side: 'front' | 'back';
  print?: KitPrint;
  /** Shows a sample print: name and number on the back, crest and team name on a front without `print`. */
  sample?: boolean;
  eager?: boolean;
  className?: string;
}) {
  const src = side === 'front' ? templateImageUrl(template) : templateBackUrl(template);
  const zones = template.zones;
  if (!src) return null;
  return (
    <span className={cn('@container relative block aspect-[3/4] overflow-hidden', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={`${template.name}, ${side === 'front' ? 'mặt trước' : 'mặt sau'}`}
        loading={eager ? 'eager' : 'lazy'}
        className="size-full object-contain"
      />
      {zones && side === 'front' && print && (
        <>
          <LogoMark zones={zones} print={print} />
          <Lettering
            text={print.teamName.trim() || 'TÊN ĐỘI'}
            zones={zones}
            point={zones.team}
            height={TEAM_NAME_HEIGHT[print.teamNameSize]}
            font={print.teamNameFont}
            className={print.teamName.trim() ? undefined : 'opacity-45'}
          />
        </>
      )}
      {zones && side === 'front' && !print && sample && (
        <span aria-hidden="true">
          <SampleCrest zones={zones} />
          <Lettering
            text="TÊN ĐỘI"
            zones={zones}
            point={zones.team}
            height={TEAM_NAME_HEIGHT.medium}
          />
        </span>
      )}
      {zones && side === 'back' && sample && (
        <span aria-hidden="true">
          <BackPrint zones={zones} back={print?.back} />
        </span>
      )}
    </span>
  );
}

/**
 * A kit on its stone plate: front and back side by side, or the front alone when the template has
 * no back picture yet.
 */
export function KitPair({
  template,
  print,
  sample,
  eager,
  className,
}: {
  template: DesignTemplate;
  print?: KitPrint;
  sample?: boolean;
  eager?: boolean;
  className?: string;
}) {
  const front = templateImageUrl(template);
  if (!template.backImage) {
    return (
      <span className={cn('block overflow-hidden bg-surface-stone', className)}>
        {front && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={front}
            alt={template.name}
            loading={eager ? 'eager' : 'lazy'}
            className="size-full object-contain"
          />
        )}
      </span>
    );
  }
  return (
    <span className={cn('flex items-center overflow-hidden bg-surface-stone', className)}>
      <KitSide
        template={template}
        side="front"
        print={print}
        sample={sample}
        eager={eager}
        className="w-1/2"
      />
      <KitSide
        template={template}
        side="back"
        print={print}
        sample={sample}
        eager={eager}
        className="w-1/2"
      />
    </span>
  );
}
