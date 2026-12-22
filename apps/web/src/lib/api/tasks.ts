import { type Role, type TaskStatus } from '@shirt-design/shared';
import { api } from './client';
import { type Answers } from './design';

export interface DesignTask {
  id: string;
  status: TaskStatus;
  requirement: string;
  designerName: string | null;
  waitReason: 'out-of-hours' | 'no-working-designer' | null;
  noTakerNotice: boolean;
  closeReason: string | null;
}

export const isOpenTask = (task: DesignTask | null | undefined) =>
  task?.status === 'WAITING' || task?.status === 'ASSIGNED';

/** `back` is what the back prints, when the designer makes the back. */
export const createViewTask = (
  id: string,
  viewId: string,
  requirement: string,
  expectedVersionId: string | null,
  back?: Answers,
  /** An earlier image of the view for the designer to start from. */
  versionId?: string,
) =>
  api<{ id: string }>(`/design/sessions/${id}/views/${viewId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ requirement, expectedVersionId, back, versionId }),
  });

export const cancelTask = (id: string) => api<void>(`/tasks/${id}/cancel`, { method: 'POST' });

export const closeTask = (id: string, reason: string) =>
  api<void>(`/tasks/${id}/close`, { method: 'POST', body: JSON.stringify({ reason }) });

/** Without a version only while the design has no AI image. */
export const createTask = (
  id: string,
  versionId: string | null,
  requirement: string,
  back?: Answers,
) =>
  api<{ id: string }>(`/design/sessions/${id}/tasks`, {
    method: 'POST',
    body: JSON.stringify({ versionId: versionId ?? undefined, requirement, back }),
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
  /** The template's name, or the product's when there is none. */
  title: string;
  /** The template's picture, a path on the API. */
  image: string | null;
  /** The newest message, whether the designer wrote it, and when it was sent. */
  preview: string;
  own: boolean;
  updatedAt: string;
  customerName: string;
  assignedAt: string | null;
  doneAt: string | null;
  closedAt: string | null;
  viewLabel: string | null;
  /** The customer's messages this designer has not opened yet. */
  unread: number;
}

export interface WaitingTaskRow {
  id: string;
  requirement: string;
  productName: string;
  colourName: string;
  customerName: string;
  viewLabel: string | null;
  queuedAt: string;
  /** Null when the customer came before any AI image. */
  imageUrl: string | null;
  /** The chosen template's picture, a path on the API, when there is no AI image. */
  templateImage: string | null;
  templateBackImage?: string | null;
}

export const getDesignerTasks = () =>
  api<{ current: DesignerTaskRow[]; waiting: WaitingTaskRow[]; past: DesignerTaskRow[] }>(
    '/designers/me/tasks',
  );

export const sendFirstReply = (id: string, text: string) =>
  api<{ ok: true; taskId: string }>(`/tasks/${id}/take`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });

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
  product: {
    name: string;
    shirtType: string;
    colour: string;
    material: string;
    size: string;
    quantity: number;
  };
  /** Null when the customer came before any AI image. */
  referenceImageUrl: string | null;
  /** The chosen template's picture, a path on the API. */
  templateImage: string | null;
  templateBackImage?: string | null;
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

/** A task for one view: the image goes into the view, approved, and the task ends. */
export const approveInChat = (id: string, versionId: string) =>
  api<void>(`/tasks/${id}/approve`, { method: 'POST', body: JSON.stringify({ versionId }) });

export const sendFinal = (
  id: string,
  final: { fileId: string; backDescription?: string; backFileId?: string },
) => api<TaskMessage>(`/tasks/${id}/final`, { method: 'POST', body: JSON.stringify(final) });

export const finishTask = (id: string) => api<void>(`/tasks/${id}/done`, { method: 'POST' });

export interface Conversation {
  id: string;
  waitReason: DesignTask['waitReason'];
  noTakerNotice: boolean;
  sessionId: string;
  templateId: string;
  designerName: string | null;
  status: TaskStatus;
  title: string;
  image: string | null;
  view: string | null;
  preview: string;
  own: boolean;
  updatedAt: string;
  unread: number;
}

/** The customer's one place for chatting with a designer. */
export const chatPath = (taskId: string) => `/messages?chat=${taskId}`;

export const listConversations = () =>
  api<Conversation[]>('/messages/inbox', { cache: 'no-store' });

export const removeConversation = ({ id, status }: Conversation) =>
  api<void>(`/messages/inbox/${id}?status=${status}`, { method: 'DELETE' });
