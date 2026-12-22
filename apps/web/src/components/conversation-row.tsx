import { Shirt } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** One conversation in the inbox of a customer or a designer. */
export function ConversationRow({
  href,
  active,
  image,
  title,
  preview,
  meta,
  unread = 0,
  action,
}: {
  href: string;
  active: boolean;
  /** A full address, or null for a shirt icon. */
  image: string | null;
  title: string;
  preview: string;
  meta: string;
  unread?: number;
  /** A button beside the link, such as "delete". */
  action?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex items-center rounded-md pr-1',
        active ? 'bg-[#e5e5e5]' : 'hover:bg-surface-subtle',
      )}
    >
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-3 pl-2 focus-visible:outline-2 lg:gap-3 lg:pl-3"
      >
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-stone">
          {image ? (
            <img width={48} height={48} alt="" src={image} className="size-12 object-contain" />
          ) : (
            <Shirt className="size-5" aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-semibold">{title}</span>
          <span
            className={cn('block truncate', unread ? 'font-semibold' : 'text-muted-foreground')}
          >
            {preview}
          </span>
          <span className="mt-1 block truncate text-xs text-muted-foreground">{meta}</span>
        </span>
        {unread > 0 && (
          <span className="rounded-full bg-foreground px-2 py-0.5 text-xs text-white">
            {unread}
            <span className="sr-only"> tin chưa đọc</span>
          </span>
        )}
      </Link>
      {action}
    </div>
  );
}
