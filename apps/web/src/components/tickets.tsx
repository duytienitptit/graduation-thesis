'use client';

import { FormEvent, useState } from 'react';
import { Badge, Empty, Loading, PageTitle, Pager, time, useAction, useLoad } from '@/components/admin-ui';
import { Modal } from '@/components/common';
import { ErrorNote } from '@/components/error-note';
import { Button } from '@/components/ui/button';
import { answerTicket, createTicket, listTickets, Ticket } from '@/lib/admin-api';
import { ROLE_LABELS } from '@/lib/api';

/** Admins answer every ticket; everyone else sends and follows their own. */
export function Tickets({ admin }: { admin: boolean }) {
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(() => listTickets(page), [page]);
  const [answering, setAnswering] = useState<Ticket | null>(null);

  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle
        title="Hỗ trợ"
        text={admin ? 'Yêu cầu hỗ trợ của mọi người dùng.' : 'Gửi câu hỏi cho cửa hàng; câu trả lời hiện ở đây.'}
      />
      {!admin && <NewTicket done={reload} />}
      <Loading error={error} data={data} />
      {data?.length === 0 && <Empty>Chưa có yêu cầu hỗ trợ nào.</Empty>}
      <ul className="grid gap-3">
        {data?.map((t) => (
          <li key={t.id} className="panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <strong>{t.subject}</strong>
                <small className="block text-muted-foreground">
                  {time(t.createdAt)}
                  {t.user && ` · ${t.user.name} (${ROLE_LABELS[t.user.role]}, ${t.user.email})`}
                </small>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={t.status === 'RESOLVED' ? 'green' : 'amber'}>
                  {t.status === 'RESOLVED' ? 'Đã xử lí' : 'Đang mở'}
                </Badge>
                {admin && (
                  <Button size="sm" variant="outline" onClick={() => setAnswering(t)}>
                    Trả lời
                  </Button>
                )}
              </div>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm">{t.body}</p>
            {t.response && (
              <p className="mt-3 whitespace-pre-line border-l-4 border-primary pl-3 text-sm">
                <span className="font-semibold">Cửa hàng trả lời: </span>
                {t.response}
              </p>
            )}
          </li>
        ))}
      </ul>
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

function NewTicket({ done }: { done: () => void }) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => createTicket(subject.trim(), body.trim()))) {
      setSubject('');
      setBody('');
      done();
    }
  }

  return (
    <form onSubmit={submit} className="panel mb-6 grid gap-3">
      <label className="grid gap-1.5">
        <span className="font-semibold">Tiêu đề</span>
        <input required minLength={3} maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label className="grid gap-1.5">
        <span className="font-semibold">Nội dung</span>
        <textarea rows={3} required minLength={5} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div>
        <Button type="submit" disabled={busy}>
          Gửi yêu cầu
        </Button>
      </div>
    </form>
  );
}

function AnswerDialog({ ticket, close, done }: { ticket: Ticket; close: () => void; done: () => void }) {
  const [response, setResponse] = useState(ticket.response ?? '');
  const [resolved, setResolved] = useState(true);
  const { busy, error, run } = useAction();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await run(() => answerTicket(ticket.id, resolved ? 'RESOLVED' : 'OPEN', response.trim()))) done();
  }

  return (
    <Modal title={`Trả lời: ${ticket.subject}`} close={close}>
      <form onSubmit={submit} className="grid gap-4">
        <p className="whitespace-pre-line text-sm text-muted-foreground">{ticket.body}</p>
        <label className="grid gap-1.5">
          <span className="font-semibold">Câu trả lời</span>
          <textarea rows={4} required minLength={3} maxLength={5000} value={response} onChange={(e) => setResponse(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="!w-auto" checked={resolved} onChange={(e) => setResolved(e.target.checked)} />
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
