'use client';

import { X } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

/** Ported from FaxTech-1's common components. */
export function Heading({
  eyebrow,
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
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
      {children}
    </div>
  );
}

/** Closes on Escape or a click outside; the page behind does not scroll. */
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [close]);

  return (
    <div
      className="modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title} className="modal">
        <header>
          <h2>{title}</h2>
          <Button size="icon" variant="ghost" aria-label="Đóng" onClick={close}>
            <X size={20} />
          </Button>
        </header>
        {children}
      </section>
    </div>
  );
}

/** A drawn shirt on a soft background, from FaxTech-1. */
export function ShirtArt({ variant = 0 }: { variant?: number }) {
  return (
    <div className={`product-art art-${variant % 4}`} aria-hidden="true">
      <div className="art-orbit" />
      <svg viewBox="0 0 240 200" fill="none">
        <path
          d="m78 39 25-9c6 15 28 15 34 0l25 9 35 32-24 26-17-13v93H84V84L67 97 43 71l35-32Z"
          fill="#fffef9"
          stroke="#d8d5cb"
          strokeWidth="2"
        />
        <path d="M103 30c4 25 30 25 34 0" stroke="#d8d5cb" strokeWidth="4" />
        <rect x="101" y="84" width="38" height="48" rx="2" fill="#226c62" />
        <circle cx="120" cy="100" r="9" fill="#c1d49a" />
        <path d="m106 125 14-15 14 15" fill="#efbd84" />
      </svg>
      <span className="art-caption">YOUR IDEAS, MADE REAL.</span>
    </div>
  );
}
