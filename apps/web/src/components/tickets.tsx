'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Loading, PageTitle, Pager, time, useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FieldLabel, Input, Textarea } from '@/components/ui/input';
import { answerTicket, createTicket, listTickets, Ticket } from '@/lib/admin-api';
import { Role, ROLE_LABELS } from '@/lib/api';
import { useApp } from '@/lib/app-context';

/** Admins answer every ticket; everyone else sends and follows their own. */
export function Tickets({ admin }: { admin: boolean }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => listTickets(page), [page]);
  const [answering, setAnswering] = useState<Ticket | null>(null);

  return (
    <div className="mx-auto max-w-5xl pb-16">
      <PageTitle
        title="Hỗ trợ"
        text={
          admin
            ? 'Yêu cầu hỗ trợ của mọi người dùng.'
            : 'Gửi câu hỏi cho cửa hàng; câu trả lời sẽ hiển thị ngay tại đây.'
        }
      />
      {!admin && <NewTicket done={reload} />}
      <Loading error={error} data={data} />
      {/* A customer has the form just above, so only admins need the empty state. */}
      {admin && data?.length === 0 && (
        <EmptyState
          title="Chưa có yêu cầu hỗ trợ nào"
          description="Hiện chưa có câu hỏi mới từ khách hàng hoặc nhân sự."
        />
      )}
      {!!data?.length && (
        <ul className="grid gap-3">
          {data.map((t) => (
            <li key={t.id} className="rounded-md border border-border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-medium text-foreground">{t.subject}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {time(t.createdAt)}
                    {t.user && ` · ${t.user.name} (${ROLE_LABELS[t.user.role]}, ${t.user.email})`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={t.status === 'RESOLVED' ? 'success' : 'pending'}>
                    {t.status === 'RESOLVED' ? 'Đã xử lí' : 'Đang mở'}
                  </Badge>
                  {admin && (
                    <Button size="sm" variant="outline" onClick={() => setAnswering(t)}>
                      Trả lời
                    </Button>
                  )}
                </div>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-foreground">
                {t.body}
              </p>
              {t.response && (
                <div className="mt-3.5 rounded-md border border-status-active-border bg-status-active-bg p-3.5 text-sm leading-relaxed text-foreground">
                  <span className="font-medium text-status-active-fg">Cửa hàng trả lời: </span>
                  <span className="whitespace-pre-line">{t.response}</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} setPage={setPage} count={data?.length ?? 0} />
      {answering && (
        <AnswerDialog
          ticket={answering}
          close={() => setAnswering(null)}
          done={() => {
            setAnswering(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

/** Examples that fit who is asking: customers ask about shirts, staff about their work. */
const EXAMPLES: Partial<Record<Role, { subject: string; body: string }>> = {
  DESIGNER: {
    subject: 'Ví dụ: Khách không trả lời tin nhắn trong task',
    body: 'Ghi task nào (tên áo, tên khách) và việc cần quản lí xử lí…',
  },
  PRODUCTION: {
    subject: 'Ví dụ: Thiếu địa chỉ giao hàng của đơn FAX-…',
    body: 'Nhập mã đơn và việc xưởng cần quản lí xử lí…',
  },
};
const CUSTOMER_EXAMPLE = {
  subject: 'Ví dụ: Tư vấn chọn size cho lớp 40 người',
  body: 'Nhập chi tiết câu hỏi hoặc mã đơn cần hỗ trợ…',
};

function NewTicket({ done }: { done: () => void }) {
  const { user } = useApp();
  const example = (user && EXAMPLES[user.role]) ?? CUSTOMER_EXAMPLE;
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const { busy, error, run } = useAction();

  // Other pages open this form with a question filled in (`supportUrl`).
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    setSubject((current) => current || (query.get('tieu-de') ?? '').slice(0, 150));
    setBody((current) => current || (query.get('noi-dung') ?? '').slice(0, 5000));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => createTicket(subject.trim(), body.trim()))) {
      setSubject('');
      setBody('');
      done();
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mb-6 grid gap-4 rounded-md border border-border bg-card p-5 sm:p-6"
    >
      <FieldLabel className="font-medium">
        <span>Tiêu đề</span>
        <Input
          required
          minLength={3}
          maxLength={150}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder={example.subject}
        />
      </FieldLabel>
      <FieldLabel className="font-medium">
        <span>Nội dung</span>
        <Textarea
          rows={3}
          required
          minLength={5}
          maxLength={5000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={example.body}
        />
      </FieldLabel>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div>
        <Button type="submit" disabled={busy}>
          Gửi yêu cầu
        </Button>
      </div>
    </form>
  );
}

function AnswerDialog({
  ticket,
  close,
  done,
}: {
  ticket: Ticket;
  close: () => void;
  done: () => void;
}) {
  const [response, setResponse] = useState(ticket.response ?? '');
  const [resolved, setResolved] = useState(true);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => answerTicket(ticket.id, resolved ? 'RESOLVED' : 'OPEN', response.trim())))
      done();
  }

  return (
    <Modal title={`Trả lời: ${ticket.subject}`} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="whitespace-pre-line rounded-md bg-surface-subtle p-3.5 text-sm text-muted-foreground">
          {ticket.body}
        </p>
        <FieldLabel className="font-medium">
          <span>Câu trả lời</span>
          <Textarea
            rows={4}
            required
            minLength={3}
            maxLength={5000}
            value={response}
            onChange={(e) => setResponse(e.target.value)}
          />
        </FieldLabel>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            className="!w-auto"
            checked={resolved}
            onChange={(e) => setResolved(e.target.checked)}
          />
          Đánh dấu đã xử lí
        </label>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div>
          <Button type="submit" disabled={busy}>
            Lưu câu trả lời
          </Button>
        </div>
      </form>
    </Modal>
  );
}
