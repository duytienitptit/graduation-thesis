'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { ErrorNote } from '@/components/error-note';
import { TaskChat } from '@/components/task-chat';
import { TaskFinish } from '@/components/task-finish';
import { apiUrl } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useTaskRoom } from '@/lib/use-task-room';

/** A storage image that says so when its link fails, as expired links do. */
function RefImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={cn(
          'grid place-items-center rounded-sm bg-surface-subtle p-3 text-center text-xs text-muted-foreground',
          className,
        )}
      >
        Không tải được ảnh. Tải lại trang để thử lại.
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- expiring storage link
  return (
    <img
      src={src}
      alt={alt}
      onError={() => setFailed(true)}
      className={cn('rounded-sm bg-surface-stone object-contain', className)}
    />
  );
}

const NOTE = 'mt-4 rounded-md border px-3.5 py-2.5 text-sm';

export default function DesignerTaskPage() {
  const { id } = useParams<{ id: string }>();
  const room = useTaskRoom(id);
  const { task, error } = room;
  const image =
    task && (task.referenceImageUrl ?? (task.templateImage && `${apiUrl}${task.templateImage}`));
  const imageTitle = task?.targetView
    ? task.targetView.type === 'FRONT'
      ? 'Mặt trước hiện tại'
      : 'Mặt trước khách đang dùng'
    : task?.referenceImageUrl
      ? 'Ảnh AI khách gửi'
      : image
        ? 'Mẫu khách chọn'
        : 'Chưa có ảnh AI';

  return (
    <div className="mx-auto max-w-6xl pb-24">
      <Link
        href="/designer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Về khu vực designer
      </Link>

      {error && (
        <ErrorNote>
          {error.status === 403 || error.status === 404
            ? 'Không tìm thấy task này, hoặc task không phải của bạn.'
            : error.message}
        </ErrorNote>
      )}

      {task && (
        <>
          <header className="mt-3 border-b border-border pb-5">
            <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
              {task.product.name}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
              {/* Size and count stay empty until the customer fills in the order list. */}
              {[
                `Khách: ${task.customerName}`,
                task.product.colour,
                task.product.material,
                task.product.size && `size ${task.product.size}`,
                task.product.quantity > 0 && `${task.product.quantity} áo`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>

            {task.targetView && (
              <p
                className={cn(
                  NOTE,
                  'border-status-active-border bg-status-active-bg text-status-active-fg',
                )}
              >
                Chỉ làm một góc: {task.targetView.label}. Ảnh của bạn sẽ vào góc này để khách duyệt.
              </p>
            )}
            {task.status === 'CLOSED' && (
              <p
                role="status"
                className={cn(
                  NOTE,
                  'border-status-neutral-border bg-status-neutral-bg text-status-neutral-fg',
                )}
              >
                Task đã đóng. Lý do: {task.closeReason}
              </p>
            )}
            {task.status === 'DONE' && (
              <p
                role="status"
                className={cn(
                  NOTE,
                  'border-status-success-border bg-status-success-bg text-status-success-fg',
                )}
              >
                Task đã hoàn thành. Bạn đã trở lại trạng thái rảnh nếu không bị tạm dừng.
              </p>
            )}
          </header>

          {/* Keep the conversation in reach on phones. */}
          <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-10">
            <aside aria-label="Thông tin khách gửi" className="min-w-0 space-y-6 max-md:order-last">
              <section>
                <h2 className="text-base font-medium text-foreground">Khách cần</h2>
                <p
                  className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed"
                  data-testid="task-requirement"
                >
                  {task.requirement}
                </p>
              </section>

              <section>
                <h2 className="text-base font-medium text-foreground">{imageTitle}</h2>
                {!task.referenceImageUrl && (
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    Khách này chưa có ảnh AI. Bạn làm mẫu từ câu trả lời bên dưới.
                  </p>
                )}
                {image && (
                  <a href={image} target="_blank" rel="noreferrer" className="mt-2 block">
                    <RefImage src={image} alt={imageTitle} className="aspect-square w-full" />
                  </a>
                )}
              </section>

              {task.uploads.length > 0 && (
                <section>
                  <h2 className="text-base font-medium text-foreground">Ảnh khách tải lên</h2>
                  <ul className="mt-2 grid grid-cols-3 gap-2">
                    {task.uploads.map((url) => (
                      <li key={url}>
                        <a href={url} target="_blank" rel="noreferrer" className="block">
                          <RefImage
                            src={url}
                            alt="Ảnh khách tải lên"
                            className="aspect-square w-full"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section>
                <h2 className="text-base font-medium text-foreground">Câu trả lời của khách</h2>
                <dl className="mt-2 divide-y divide-border border-y border-border text-sm">
                  {task.answers.map((answer) => (
                    <div key={answer.id} className="py-2">
                      <dt className="text-muted-foreground">{answer.label}</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap font-medium">{answer.text}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </aside>

            <div className="min-w-0">
              <TaskChat room={room} />
              {task.status === 'ASSIGNED' && task.side === 'DESIGNER' && (
                <TaskFinish task={task} reload={room.reloadTask} />
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
