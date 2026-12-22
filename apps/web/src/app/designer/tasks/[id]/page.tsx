'use client';

import { useParams } from 'next/navigation';
import { TaskConversation } from '@/components/task-conversation';

export default function DesignerTaskPage() {
  const { id } = useParams<{ id: string }>();
  return <TaskConversation key={id} id={id} backHref="/designer" />;
}
