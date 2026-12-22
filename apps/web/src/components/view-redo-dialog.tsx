'use client';

import { useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { RegionGuide, RegionPicker } from '@/components/region-picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/input';
import type { EditRegion } from '@shirt-design/shared';

/**
 * "Tạo lại" for one view: draw a box where to change, say what to change, or leave both to draw it again.
 * Mounted while open, so each opening starts empty.
 */
export function ViewRedoDialog({
  type,
  label,
  imageUrl,
  versionNumber,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  type: string;
  label: string;
  imageUrl: string;
  /** Which of the view's images this is, when it has more than one. */
  versionNumber?: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (note: string, region?: EditRegion) => void;
}) {
  const [note, setNote] = useState('');
  const [region, setRegion] = useState<EditRegion | null>(null);
  const front = type === 'FRONT';
  const written = !!note.trim();

  return (
    <Dialog
      open
      // A press beside the popup must not throw away what was drawn and typed.
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent
        showClose={!busy}
        className="max-w-4xl"
        aria-busy={busy}
        data-testid={`view-redo-${type}`}
      >
        <DialogHeader>
          <DialogTitle>Tạo lại {label.toLowerCase()}</DialogTitle>
          <DialogDescription>
            AI sửa ngay trên {versionNumber ? `bản ${versionNumber}` : 'ảnh này'}. Dùng 1 lượt.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(note, region ?? undefined);
          }}
          className="grid gap-5 md:grid-cols-2 md:gap-6"
        >
          <div className="relative aspect-square self-start overflow-hidden rounded-sm bg-surface-stone">
            {/* eslint-disable-next-line @next/next/no-img-element -- expiring storage link */}
            <img src={imageUrl} alt={label} className="size-full object-contain" />
            <RegionPicker src={imageUrl} region={region} onChange={setRegion} />
            {!region && (
              <p className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium whitespace-nowrap text-background">
                Kéo để vẽ khung
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <section>
              <h3 className="text-sm font-medium text-foreground">1. Khoanh chỗ cần sửa</h3>
              <RegionGuide
                region={region}
                disabled={busy || !region}
                clearLabel="Xóa khung"
                onClear={() => setRegion(null)}
              />
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Muốn sửa cả ảnh thì bỏ qua bước này.
              </p>
            </section>

            <section>
              <label htmlFor="view-redo-note" className="block text-sm font-medium text-foreground">
                2. Viết bạn muốn sửa gì
              </label>
              <Textarea
                id="view-redo-note"
                rows={3}
                maxLength={1000}
                value={note}
                disabled={busy}
                onChange={(event) => setNote(event.target.value)}
                placeholder={
                  region
                    ? 'Ví dụ: bỏ số ở đây, đổi chữ này sang màu trắng'
                    : front
                      ? 'Ví dụ: làm logo to hơn, tên đội màu trắng'
                      : 'Ví dụ: chữ Tiến bị sai dấu, số 7 to hơn'
                }
                className="mt-2"
              />
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {region && !written
                  ? 'Hãy viết cần sửa gì trong khung.'
                  : !written &&
                    `Để trống cả hai bước thì AI vẽ lại ${front ? 'mặt trước từ mẫu áo' : 'góc này từ mặt trước'}.`}
                {written &&
                  front &&
                  'Mặt sau giữ nguyên. Ảnh cận không tự đổi theo; bạn vẽ lại sau nếu cần.'}
              </p>
            </section>

            {error && <ErrorNote>{error}</ErrorNote>}

            <div className="flex flex-wrap gap-2 md:mt-auto">
              <Button type="submit" disabled={busy || (!!region && !written)}>
                {busy ? 'Đang gửi…' : written || region ? 'Sửa góc này' : 'Vẽ lại góc này'}
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                Thôi
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
