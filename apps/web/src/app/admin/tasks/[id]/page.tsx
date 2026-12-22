'use client';

import { useParams } from 'next/navigation';
import { RoleGate } from '@/components/role-gate';
import { TaskConversation } from '@/components/task-conversation';

/** What the customer and the designer said, read before giving a task back or cancelling it. */
export default function AdminTaskPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleGate roles={['ADMIN']}>
      {() => (
        <section
          aria-label="Trao đổi của task"
          className="mx-auto flex h-[calc(100dvh-10rem)] min-h-80 max-w-6xl flex-col overflow-hidden rounded-md border border-border"
        >
          <TaskConversation key={id} id={id} backHref="/admin/tasks" />
        </section>
      )}
    </RoleGate>
  );
}
