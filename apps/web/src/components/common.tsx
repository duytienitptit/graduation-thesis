'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function Heading({
  title,
  text,
  children,
}: {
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
