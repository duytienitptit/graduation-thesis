'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Modal } from '@/components/common';
import { buttonVariants } from '@/components/ui/button';
import { SHOP_PHONE, SHOP_PHONE_LABEL, SHOP_ZALO_URL } from '@/lib/contact';
import { cn } from '@/lib/utils';

export function ZaloContact() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const inChat = path.startsWith('/design/') || path.startsWith('/messages');
  return (
    <>
      <button
        type="button"
        aria-label="Liên hệ Zalo"
        aria-haspopup="dialog"
        title="Liên hệ Zalo"
        onClick={() => setOpen(true)}
        className={cn(
          'fixed z-40 grid place-items-center rounded-full bg-[#0068ff] text-white shadow-lg ring-4 ring-white/90 transition-colors hover:bg-[#0056d6] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600',
          inChat
            ? 'right-3 bottom-[calc(1rem+var(--bottom-bar,0px))] size-12 max-[1300px]:static max-[1300px]:size-9 max-[1300px]:shadow-none max-[1300px]:ring-0'
            : 'right-4 bottom-[calc(1.25rem+var(--bottom-bar,0px))] size-12 sm:right-6 sm:size-14',
        )}
      >
        <svg aria-hidden="true" viewBox="0 0 48 48" className="size-full">
          <path
            fill="white"
            d="M24 7C13 7 5 14 5 23c0 5 2 9 7 12l-2 6 9-3c13 3 24-4 24-15C43 14 35 7 24 7Z"
          />
          <text
            x="24"
            y="28"
            textAnchor="middle"
            fill="#0068ff"
            fontFamily="Arial,sans-serif"
            fontSize="14"
            fontWeight="bold"
            letterSpacing="-.7"
          >
            Zalo
          </text>
        </svg>
      </button>
      {open && (
        <Modal
          title="Liên hệ qua Zalo"
          close={() => setOpen(false)}
          className="max-w-sm rounded-3xl"
        >
          <div className="text-center">
            <p className="text-sm text-muted-foreground">
              Mở Zalo và quét mã để nhắn tin với FaxTech.
            </p>
            <img
              src={`/zalo-${SHOP_PHONE}.png`}
              width={222}
              height={222}
              alt={`Mã QR Zalo ${SHOP_PHONE}`}
              className="mx-auto my-3"
            />
            <p className="mb-4 text-lg font-semibold tabular-nums">{SHOP_PHONE_LABEL}</p>
            <a
              href={SHOP_ZALO_URL}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants(), 'w-full bg-[#0068ff] hover:bg-[#0056d6]')}
            >
              Nhắn tin trên Zalo
            </a>
          </div>
        </Modal>
      )}
    </>
  );
}

export function ShopContact({ designId }: { designId: string }) {
  return (
    <div data-testid="shop-contact" className="mt-4 rounded-md bg-surface-subtle p-4 text-sm">
      Cần hỗ trợ đặt cọc?{' '}
      <a href={SHOP_ZALO_URL} target="_blank" rel="noreferrer" className="font-medium underline">
        Nhắn Zalo cho FaxTech
      </a>{' '}
      và gửi mã thiết kế <span className="break-all">{designId}</span>.
    </div>
  );
}
