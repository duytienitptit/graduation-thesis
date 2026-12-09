import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Under every AI image that carries text from the answers: image models can drop or bend
 * Vietnamese accents, so the customer checks the words before going on.
 */
export function AiTextNote({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 text-xs leading-relaxed text-muted-foreground',
        className,
      )}
      data-testid="ai-text-note"
    >
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <div className="min-w-0">
        <p>
          AI có thể vẽ sai chữ hoặc dấu. Nếu chưa đúng, bạn có thể tạo lại hoặc nhờ designer sửa.
        </p>
        {children}
      </div>
    </div>
  );
}
