'use client';

import { Plus, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';

export function MessageComposer({
  label,
  value,
  onChange,
  disabled,
  placeholder,
  onAttach,
  integrated = false,
  sendLabel = 'Gửi',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  placeholder: string;
  onAttach?: () => void;
  integrated?: boolean;
  sendLabel?: string;
}) {
  return (
    <div
      className={
        integrated
          ? 'flex items-end gap-1 rounded-lg border border-border-strong p-1.5 transition-shadow focus-within:border-foreground focus-within:ring-2 focus-within:ring-ring/15'
          : 'flex items-end gap-2'
      }
    >
      {onAttach && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Gửi tệp"
          title="Gửi tệp PNG, JPG hoặc PDF, tối đa 10 MB"
          disabled={disabled}
          onClick={onAttach}
          className="size-11 text-foreground hover:bg-surface-subtle"
        >
          <Plus className="size-6" aria-hidden="true" />
        </Button>
      )}
      <Textarea
        aria-label={label}
        rows={1}
        maxLength={2000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            if (!disabled && value.trim() && !e.repeat) e.currentTarget.form?.requestSubmit();
          }
        }}
        placeholder={placeholder}
        className={
          integrated
            ? 'max-h-36 min-h-11 min-w-0 resize-none border-0 bg-transparent px-2.5 py-2.5 text-base leading-6 focus-visible:shadow-none focus-visible:ring-0 [field-sizing:content]'
            : 'max-h-36 min-h-11 min-w-0 resize-none rounded-3xl border-transparent bg-surface-subtle px-4 py-2.5 leading-6 [field-sizing:content]'
        }
      />
      <Button
        type="submit"
        size="icon"
        aria-label={sendLabel}
        title={sendLabel}
        disabled={disabled || !value.trim()}
        className="size-11"
      >
        <Send className="size-5" aria-hidden="true" />
      </Button>
    </div>
  );
}
