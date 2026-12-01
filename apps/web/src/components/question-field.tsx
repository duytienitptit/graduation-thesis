'use client';

import { Check, ImagePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Input, Textarea } from '@/components/ui/input';
import { ApiError, AnswerError, getImageUrl, Question, uploadImage } from '@/lib/api';
import { cn } from '@/lib/utils';

const ERROR_LABELS: Record<AnswerError['code'], string> = {
  required: 'Hãy trả lời câu này.',
  invalid: 'Câu trả lời này không hợp lệ.',
  'too-long': 'Nội dung quá dài. Hãy rút ngắn lại.',
  'too-many-files': 'Có quá nhiều ảnh. Hãy bỏ bớt.',
  'too-many-picks': 'Bạn chọn quá nhiều. Hãy bỏ bớt.',
  unknown: 'Câu hỏi này không còn dùng nữa.',
};

interface FieldProps<Value> {
  question: Question;
  value: Value;
  error?: AnswerError['code'];
  disabled: boolean;
  onChange: (value: Value) => void;
}

function Label({ question }: { question: Question }) {
  return (
    <>
      <span className="text-base font-medium text-foreground">{question.label}</span>
      {!question.required && !question.requiredWhen && (
        <span className="ml-2 text-xs font-normal text-muted-foreground">Không bắt buộc</span>
      )}
      {question.hint && (
        <span className="mt-1 block text-sm font-normal leading-relaxed text-muted-foreground">
          {question.hint}
        </span>
      )}
    </>
  );
}

/** Up to `maxPicks` colours from the palette, as swatch toggles. */
function ColoursField({ question, value, disabled, onChange }: FieldProps<string[]>) {
  if (question.type !== 'colours') return null;
  const picked = value ?? [];
  const full = picked.length >= question.maxPicks;
  return (
    <fieldset>
      <legend>
        <Label question={question} />
      </legend>
      <div className="mt-3 flex flex-wrap gap-2">
        {question.options.map((option) => {
          const on = picked.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              disabled={disabled || (!on && full)}
              onClick={() =>
                onChange(on ? picked.filter((pick) => pick !== option.value) : [...picked, option.value])
              }
              className={cn(
                'inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-40',
                on
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border-strong bg-background text-foreground hover:border-foreground',
              )}
            >
              <span
                aria-hidden="true"
                className="size-4 rounded-full border border-black/15"
                style={{ background: option.hex }}
              />
              {option.label}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground tabular-nums">
        Đã chọn {picked.length}/{question.maxPicks}
      </p>
    </fieldset>
  );
}

/** One choice shown as 1:1 studio picture cards; missing images degrade cleanly to a text card. */
function PictureChoice({ question, value, disabled, onChange }: FieldProps<string | undefined>) {
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  if (question.type !== 'choice') return null;
  return (
    <fieldset>
      <legend>
        <Label question={question} />
      </legend>
      <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {question.options.map((option) => {
          const selected = value === option.value;
          const showImage = Boolean(option.image) && !broken[option.value];
          return (
            <label
              key={option.value}
              className={cn(
                'group relative flex min-h-11 cursor-pointer flex-col overflow-hidden rounded-sm border bg-card transition-colors duration-150 ease-[var(--ease-out-expo)] has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-disabled:cursor-default has-disabled:opacity-65',
                selected
                  ? 'border-foreground ring-1 ring-foreground'
                  : 'border-border hover:border-foreground has-disabled:hover:border-border',
              )}
            >
              <input
                type="radio"
                name={question.id}
                className="sr-only"
                disabled={disabled}
                checked={selected}
                onChange={() => onChange(option.value)}
              />
              {showImage ? (
                <span className="relative aspect-square w-full overflow-hidden bg-surface-stone">
                  {/* eslint-disable-next-line @next/next/no-img-element -- studio option render from /public */}
                  <img
                    src={option.image}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-300 ease-[var(--ease-out-expo)] group-hover:scale-[1.025]"
                    onError={() => setBroken((current) => ({ ...current, [option.value]: true }))}
                  />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-full items-center border-b border-border bg-surface-stone px-3.5"
                >
                  <span className="h-1 w-5 rounded-full bg-foreground/25 transition-colors group-hover:bg-foreground" />
                </span>
              )}
              <span className="flex flex-1 items-center justify-between gap-2 px-3.5 py-3 text-sm font-medium leading-snug text-foreground">
                <span>{option.label}</span>
              </span>
              {selected && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 inline-flex size-6 items-center justify-center rounded-full bg-foreground text-background shadow-[var(--shadow-sm)]"
                >
                  <Check className="size-3.5 stroke-[2.5]" />
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function UploadField({ question, value, disabled, onChange }: FieldProps<string[]>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const maxFiles = question.type === 'upload' ? question.maxFiles : 0;

  useEffect(() => {
    for (const id of value) {
      if (urls[id]) continue;
      getImageUrl(id)
        .then((url) => setUrls((current) => ({ ...current, [id]: url })))
        .catch(() => undefined);
    }
  }, [value, urls]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { fileId, url } = await uploadImage(file);
      setUrls((current) => ({ ...current, [fileId]: url }));
      onChange([...value, fileId]);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div>
      <div>
        <Label question={question} />
      </div>
      <p className="mt-1 text-xs text-muted-foreground tabular-nums">
        PNG hoặc JPG · Tối đa 10 MB · Tối đa {maxFiles} ảnh
      </p>

      {value.length > 0 && (
        <ul className="mt-3.5 flex flex-wrap gap-3">
          {value.map((id) => (
            <li key={id} className="w-28">
              <div className="size-28 overflow-hidden rounded-sm border border-border bg-surface-stone p-1">
                {urls[id] && (
                  // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
                  <img src={urls[id]} alt="Ảnh đã tải lên" className="size-full object-contain" />
                )}
              </div>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => onChange(value.filter((other) => other !== id))}
                  className="mt-1.5 inline-flex min-h-8 items-center text-xs font-medium text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Bỏ ảnh này
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!disabled && value.length < maxFiles && (
        <label className="mt-3.5 flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border-strong bg-surface-subtle px-4 py-5 text-center transition-colors hover:border-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg"
            aria-label={question.label}
            className="sr-only"
            disabled={busy}
            onChange={(event) => void upload(event.target.files?.[0])}
          />
          <ImagePlus className="size-5 text-muted-foreground" aria-hidden="true" />
          <span className="text-sm font-medium text-foreground">
            {busy ? 'Đang tải ảnh lên…' : 'Chọn ảnh từ thiết bị'}
          </span>
        </label>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function QuestionField(props: FieldProps<string | string[] | undefined>) {
  const { question, value, error, disabled, onChange } = props;

  const field = (() => {
    switch (question.type) {
      case 'choice':
        if (question.options.some((option) => option.image)) {
          return (
            <PictureChoice
              question={question}
              value={value as string | undefined}
              disabled={disabled}
              onChange={onChange}
            />
          );
        }
        return (
          <fieldset>
            <legend>
              <Label question={question} />
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {question.options.map((option) => {
                const selected = value === option.value;
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border px-5 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-disabled:cursor-default has-disabled:opacity-65',
                      selected
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border-strong bg-background text-foreground hover:border-foreground has-disabled:hover:border-border-strong',
                    )}
                  >
                    <input
                      type="radio"
                      name={question.id}
                      className="sr-only"
                      disabled={disabled}
                      checked={selected}
                      onChange={() => onChange(option.value)}
                    />
                    {option.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      case 'text':
      case 'longText': {
        return (
          <div>
            <label htmlFor={question.id} className="block">
              <Label question={question} />
            </label>
            {question.type === 'text' ? (
              <Input
                id={question.id}
                value={(value as string) ?? ''}
                disabled={disabled}
                placeholder={question.placeholder}
                maxLength={300}
                onChange={(e) => onChange(e.target.value)}
                className="mt-3 max-w-xl"
              />
            ) : (
              <Textarea
                id={question.id}
                rows={3}
                value={(value as string) ?? ''}
                disabled={disabled}
                placeholder={question.placeholder}
                maxLength={2000}
                onChange={(e) => onChange(e.target.value)}
                className="mt-3 max-w-xl"
              />
            )}
          </div>
        );
      }
      case 'upload':
        return (
          <UploadField
            question={question}
            value={(value as string[]) ?? []}
            disabled={disabled}
            onChange={onChange}
          />
        );
      case 'colours':
        return (
          <ColoursField
            question={question}
            value={(value as string[]) ?? []}
            disabled={disabled}
            onChange={onChange}
          />
        );
      case 'template':
        return null;
    }
  })();

  if (!field) return null;

  return (
    <div className="mt-8 first:mt-0" id={`question-${question.id}`}>
      {field}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-destructive">
          {ERROR_LABELS[error]}
        </p>
      )}
    </div>
  );
}
