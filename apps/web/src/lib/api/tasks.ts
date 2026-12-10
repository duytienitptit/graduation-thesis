import { type Role, type TaskStatus } from '@shirt-design/shared';
import { api } from './client';
import { type Answers } from './design';

export interface DesignTask {
  id: string;
  status: TaskStatus;
  requirement: string;
  designerName: string | null;
  waitReason: 'out-of-hours' | 'no-free-designer' | null;
  noTakerNotice: boolean;
  closeReason: string | null;
}

export const isOpenTask = (task: DesignTask | null | undefined) =>
  task?.status === 'WAITING' || task?.status === 'ASSIGNED';

/** `back` is what the back prints, when the designer makes the back. */
export const createViewTask = (id: string, viewId: string, requirement: string, back?: Answers) =>
  api<unknown>(`/design/sessions/${id}/views/${viewId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ requirement, back }),
  });

export const cancelTask = (id: string) => api<void>(`/tasks/${id}/cancel`, { method: 'POST' });

export const closeTask = (id: string, reason: string) =>
  api<void>(`/tasks/${id}/close`, { method: 'POST', body: JSON.stringify({ reason }) });

export const createTask = (id: string, versionId: string, requirement: string, back: Answers) =>
  api<unknown>(`/design/sessions/${id}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ versionId, requirement, back }),
  });

export interface DesignerSummary {
  state: 'FREE' | 'BUSY' | 'PAUSED';
}

export const getDesignerMe = () => api<DesignerSummary>('/designers/me');

export interface DesignerTaskRow {
  id: string;
  status: DesignTask['status'];
  requirement: string;
  productName: string;
  customerName: string;
  assignedAt: string | null;
  doneAt: string | null;
  closedAt: string | null;
  viewLabel: string | null;
}

export interface WaitingTaskRow {
  id: string;
  requirement: string;
  productName: string;
  colourName: string;
  customerName: string;
  viewLabel: string | null;
  queuedAt: string;
  imageUrl: string;
}

export const getDesignerTasks = () =>
  api<{ current: DesignerTaskRow | null; waiting: WaitingTaskRow[]; past: DesignerTaskRow[] }>(
    '/designers/me/tasks',
  );

/** The task is still waiting and the designer is Free; the first press wins. */
export const takeTask = (id: string) =>
  api<{ ok: true; taskId: string }>(`/tasks/${id}/take`, { method: 'POST' });

export interface TaskDetail {
  id: string;
  side: 'CUSTOMER' | 'DESIGNER' | 'ADMIN';
  status: DesignTask['status'];
  sessionId: string;
  requirement: string;
  customerName: string;
  designerName: string | null;
  closeReason: string | null;
  targetView: { type: string; label: string } | null;
  product: { name: string; colour: string; material: string; size: string; quantity: number };
  referenceImageUrl: string;
  answers: { id: string; label: string; text: string }[];
  uploads: string[];
  agreedVersionId: string | null;
  finalVersionId: string | null;
  finalImageUrl: string | null;
  backDescription: string | null;
  backImageUrl: string | null;
}

export interface TaskMessage {
  id: string;
  taskId: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  kind: 'TEXT' | 'FILE' | 'SAMPLE' | 'FINAL';
  text: string | null;
  versionId: string | null;
  createdAt: string;
  /** When the other person's browser got it, on any page, and when they had the chat open. */
  receivedAt: string | null;
  seenAt: string | null;
  imageUrl: string | null;
  attachment: { url: string; mimeType: string } | null;
}

/** The `task.receipt` event: messages of one task that arrived or were seen. */
export interface TaskReceipt {
  taskId: string;
  messages: Pick<TaskMessage, 'id' | 'receivedAt' | 'seenAt'>[];
}

export const getTask = (id: string) => api<TaskDetail>(`/tasks/${id}`);

export const getTaskMessages = (id: string) => api<TaskMessage[]>(`/tasks/${id}/messages`);

export const sendTaskMessage = (id: string, message: { text?: string; fileId?: string }) =>
  api<TaskMessage>(`/tasks/${id}/messages`, { method: 'POST', body: JSON.stringify(message) });

/** This browser is on the website, so every message to this person has arrived. */
export const markMessagesReceived = () => api<void>('/messages/received', { method: 'POST' });

export const markTaskSeen = (id: string) => api<void>(`/tasks/${id}/seen`, { method: 'POST' });

export const sendSample = (id: string, fileId: string, text?: string) =>
  api<TaskMessage>(`/tasks/${id}/samples`, {
    method: 'POST',
    body: JSON.stringify({ fileId, text }),
  });

export const agreeToSample = (id: string, versionId: string) =>
  api<void>(`/tasks/${id}/agree`, { method: 'POST', body: JSON.stringify({ versionId }) });

export const sendFinal = (
  id: string,
  final: { fileId: string; backDescription?: string; backFileId?: string },
) => api<TaskMessage>(`/tasks/${id}/final`, { method: 'POST', body: JSON.stringify(final) });

export const finishTask = (id: string) => api<void>(`/tasks/${id}/done`, { method: 'POST' });
