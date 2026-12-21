'use client';

import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';

export function MessageComposer({
  label,
  value,
  onChange,
  disabled,
  placeholder,
  sendLabel = 'Gửi',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  placeholder: string;
  sendLabel?: string;
}) {
  return (
    <div className="flex items-end gap-2">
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
        className="max-h-36 min-h-11 min-w-0 resize-none rounded-3xl border-transparent bg-surface-subtle px-4 py-2.5 leading-6 [field-sizing:content]"
      />
      <Button
        type="submit"
        size="icon"
        aria-label={sendLabel}
        title={sendLabel}
        disabled={disabled || !value.trim()}
        className="size-11 bg-[#24584b] hover:bg-[#183d35]"
      >
        <Send className="size-5" aria-hidden="true" />
      </Button>
    </div>
  );
}
