import type { EditRegion, KitGroup } from '@shirt-design/shared';
import { type Option, type Quote } from './catalog';
import { api } from './client';
import { type DesignTask } from './tasks';

export type Answers = Record<string, string | string[]>;

export type SessionStatus = 'ANSWERING' | 'ANSWERED' | 'VIEWS' | 'LOCKED' | 'DESIGNER';

export interface DesignSession {
  id: string;
  status: SessionStatus;
  answers: Answers;
  createdAt: string;
  /** Only in the list: the front view, else the newest image, else null. */
  imageUrl?: string | null;
  /** Only in the list: the later of the session's own change and its newest image. */
  changedAt?: string;
  specSnapshot: {
    product: Option & { shirtType: string };
    colour: Option & { hex: string };
    material: Option;
    size: string;
    quantity: number;
    /** The price shown when the session began; older sessions have none. */
    quote?: Quote;
    /** A team template with no colour chosen takes its palette from the design. */
    colourFromDesign?: boolean;
    /** The order list from step 2. Sessions from before it have none. */
    kitOrder?: { members: Member[]; ready: boolean; revision: number };
  };
}

export const listSessions = () => api<DesignSession[]>('/design/sessions');

export const getSession = (id: string) => api<DesignSession>(`/design/sessions/${id}`);

/** "Xóa bản nháp": hides a draft that is not locked and has no task waiting or in progress. */
export const hideSession = (id: string) =>
  api<void>(`/design/sessions/${id}`, { method: 'DELETE' });

/** A studio draft: size and quantity come later, in the order list. */
export const startDraft = (body: { productId: string; colourId?: string; templateId?: string }) =>
  api<DesignSession>('/design/kits', { method: 'POST', body: JSON.stringify(body) });

/** Step 2: one row per shirt. Returns the new specs with their price. */
export const saveRoster = (id: string, members: Member[]) =>
  api<DesignSession['specSnapshot']>(`/design/sessions/${id}/roster`, {
    method: 'PUT',
    body: JSON.stringify({ members }),
  });

export const saveAnswers = (id: string, answers: Answers) =>
  api<DesignSession>(`/design/sessions/${id}/answers`, {
    method: 'PUT',
    body: JSON.stringify({ answers }),
  });

export const submitAnswers = (id: string) =>
  api<DesignSession>(`/design/sessions/${id}/answers/submit`, { method: 'POST' });

export const getImageUrl = async (fileId: string) =>
  (await api<{ url: string }>(`/files/${fileId}/download-url`)).url;

export interface DesignVersion {
  id: string;
  parentVersionId: string | null;
  source: 'AI' | 'DESIGNER';
  editRequest: string | null;
  createdAt: string;
  imageUrl: string;
}

/** One image a view has had. */
export interface ViewVersion {
  id: string;
  source: 'AI' | 'DESIGNER';
  editRequest: string | null;
  /** The back only: what this image prints. Older images do not say. */
  backAnswers: Answers | null;
  outdated: boolean;
  createdAt: string;
  imageUrl: string;
}

export interface ProductView {
  versionId: string | null;
  id: string;
  type: 'FRONT' | 'BACK' | 'CLOSE_UP' | 'EXTRA';
  position: number;
  status: 'PENDING' | 'READY' | 'APPROVED';
  description: string | null;
  jobStatus: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | null;
  imageUrl: string | null;
  /** Who made the view's image: the AI or a designer. */
  source: 'AI' | 'DESIGNER' | null;
  /** Drawn from a front that has changed since, so it may not match any more. */
  outdated: boolean;
  /** Every image of this view, oldest first, the current one included. */
  versions: ViewVersion[];
  /** The latest designer task for this view, if any. */
  task: DesignTask | null;
}

export interface Member {
  name: string;
  size: string;
  number: string;
  lines: string;
}

export interface KitSpecs {
  product: Option;
  quantity: number;
  kitOrder: { members: Member[]; ready: boolean; revision: number };
  quote?: Quote;
}

/** The customer's AI turns today. */
export interface AiUsage {
  used: number;
  limit: number;
  remaining: number;
  resetsAt: string;
}

export const getAiUsage = () => api<AiUsage>('/design/usage');

export interface Workspace {
  /** Set for a kit with lettering of its own, so the back offers no fonts. */
  kitGroup: KitGroup | null;
  /** A print from the gallery: only its shirt changes colour, so there is no AI edit. */
  galleryPrint: boolean;
  kitSpecs?: KitSpecs | null;
  status: SessionStatus;
  lockedProductId: string | null;
  /** A designer made the whole shirt and described the back, so the customer is not asked. */
  designerBack: boolean;
  task: DesignTask | null;
  views: ProductView[];
  versions: DesignVersion[];
  latestJob: {
    connectionFailed?: boolean;
    id: string;
    kind: 'CREATE' | 'EDIT';
    status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';
  } | null;
  usage: AiUsage;
  /** The texts the AI prints from the answers, on the front and on the back. */
  printedTexts: { front: string[]; back: string[] };
}

export const getWorkspace = (id: string) => api<Workspace>(`/design/sessions/${id}/workspace`);

export const createImage = (id: string) =>
  api<{ id: string }>(`/design/sessions/${id}/images`, { method: 'POST' });

/** With `region`, the box the customer drew, only that part of the image may change. */
export const editImage = (id: string, versionId: string, request: string, region?: EditRegion) =>
  api<{ id: string }>(`/design/sessions/${id}/edits`, {
    method: 'POST',
    body: JSON.stringify({ versionId, request, region }),
  });

/** "Vẽ lại chữ": the AI redraws the answers' front texts on this image. 1 credit. */
export const redrawText = (id: string, versionId: string) =>
  api<{ id: string }>(`/design/sessions/${id}/text-redraws`, {
    method: 'POST',
    body: JSON.stringify({ versionId }),
  });

export const chooseMainImage = (id: string, versionId: string) =>
  api<unknown>(`/design/sessions/${id}/main-image`, {
    method: 'POST',
    body: JSON.stringify({ versionId }),
  });

const viewAction = (id: string, viewId: string, action: string, body: object = {}) =>
  api<unknown>(`/design/sessions/${id}/views/${viewId}/${action}`, {
    method: 'POST',
    body: JSON.stringify(body),
  });

/** `back` is what the back prints; only the back view takes it. */
export const generateView = (id: string, viewId: string, back?: Answers) =>
  viewAction(id, viewId, 'generate', { back });

/**
 * "Tạo lại": with a note, the AI edits the view's image as asked; without, it draws the view again.
 * `versionId` is the image to go on from, which may be an earlier one. `region` is the box the
 * customer drew on it; it needs a note.
 */
export const regenerateView = (
  id: string,
  viewId: string,
  note = '',
  versionId?: string,
  region?: EditRegion,
) => viewAction(id, viewId, 'regenerate', { note: note.trim() || undefined, versionId, region });

/** Draws a made back again with other content. */
export const changeBack = (id: string, viewId: string, back: Answers) =>
  viewAction(id, viewId, 'regenerate', { back });

export const approveView = (id: string, viewId: string, versionId?: string) =>
  viewAction(id, viewId, 'approve', { versionId });

export const lockProduct = (id: string) =>
  api<unknown>(`/design/sessions/${id}/lock`, { method: 'POST' });
