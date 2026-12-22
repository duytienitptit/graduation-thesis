'use client';

import { ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ColouredShirtPreview } from '@/components/shirt-preview';
import { Button } from '@/components/ui/button';
import { type Product } from '@/lib/api';
import { type StudioFile } from '@/lib/studio-answers';
import { cn } from '@/lib/utils';
import { MAX_FILE_SIZE } from '@shirt-design/shared';

export function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="rounded-md border border-border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
      {hint && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <Button
          key={option.value}
          type="button"
          size="xs"
          variant={value === option.value ? 'default' : 'outline'}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

export function FilePick({
  label,
  file,
  onPick,
  onClear,
}: {
  label: string;
  file?: StudioFile;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  function change(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    if (!['image/jpeg', 'image/png'].includes(picked.type) || picked.size > MAX_FILE_SIZE) {
      setError('Hãy chọn ảnh JPG hoặc PNG tối đa 10 MB.');
      return;
    }
    setError('');
    onPick(picked);
  }
  return (
    <div className="space-y-1.5">
      {file ? (
        <p className="flex w-fit max-w-full items-center gap-2 rounded-sm bg-surface-subtle py-1 pr-1 pl-2.5 text-sm">
          <span className="truncate">{file.name}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={`Bỏ ${file.name}`}
            onClick={onClear}
          >
            <X aria-hidden="true" />
          </Button>
        </p>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
          <ImagePlus aria-hidden="true" />
          {label}
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        aria-label={label}
        onChange={change}
      />
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function ColourGrid({
  product,
  value,
  onChange,
}: {
  product: Product;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div role="group" aria-label="Màu áo" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {product.colours.map((colour) => (
        <button
          key={colour.id}
          type="button"
          aria-pressed={value === colour.id}
          onClick={() => onChange(colour.id)}
          className={cn(
            'overflow-hidden rounded-md border bg-background text-center text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === colour.id
              ? 'border-foreground ring-1 ring-foreground'
              : 'border-border hover:border-border-strong',
          )}
        >
          <span className="block aspect-square overflow-hidden bg-surface-stone">
            <ColouredShirtPreview shirtType={product.shirtType} colourHex={colour.hex} />
          </span>
          <span className="flex min-h-8 items-center justify-center gap-1 px-1 py-1.5 leading-tight">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full border border-border-strong"
              style={{ backgroundColor: colour.hex }}
            />
            {colour.name}
          </span>
        </button>
      ))}
    </div>
  );
}

export function useObjectUrl(file?: File) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}
