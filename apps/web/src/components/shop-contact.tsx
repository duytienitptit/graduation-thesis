import Link from 'next/link';
import { MessageCircle, Phone, Send } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { SHOP_PHONE_LABEL, SHOP_PHONE_URL, SHOP_ZALO_URL, supportUrl } from '@/lib/contact';

/** Ways to reach the shop when the customer cannot go on alone. */
export function ShopContact({
  title,
  subject,
  body,
  className,
}: {
  title: string;
  /** Filled into a new support question. */
  subject: string;
  body: string;
  className?: string;
}) {
  return (
    <div
      data-testid="shop-contact"
      className={cn('rounded-md border border-border bg-surface-subtle p-4', className)}
    >
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Gọi hoặc nhắn Zalo{' '}
        <span className="font-medium text-foreground tabular-nums">{SHOP_PHONE_LABEL}</span>, hoặc
        gửi câu hỏi kèm mã thiết kế.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={SHOP_PHONE_URL} className={buttonVariants({ size: 'sm' })}>
          <Phone aria-hidden="true" />
          Gọi cửa hàng
        </a>
        <a
          href={SHOP_ZALO_URL}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ size: 'sm', variant: 'outline' })}
        >
          <MessageCircle aria-hidden="true" />
          Nhắn Zalo
        </a>
        <Link
          href={supportUrl(subject, body)}
          className={buttonVariants({ size: 'sm', variant: 'outline' })}
        >
          <Send aria-hidden="true" />
          Gửi câu hỏi
        </Link>
      </div>
    </div>
  );
}
