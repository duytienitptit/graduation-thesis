import { promptRejectedMessage } from './prompt-rejected';

const CONFIGURED = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

/**
 * The API's address. A path such as /api means the API sits behind the same address as the
 * site (the demo deploy, scripts/demo.sh); otherwise it is a separate origin, as in development.
 */
function apiBase() {
  if (CONFIGURED.startsWith('/')) return CONFIGURED.replace(/\/$/, '');

  const configured = new URL(CONFIGURED);
  // On this machine, call the API on the same loopback name as the page (localhost or 127.0.0.1),
  // so each name keeps its own login cookie: a customer in one tab, an admin in another.
  const loopback = ['localhost', '127.0.0.1'];
  if (
    typeof window !== 'undefined' &&
    loopback.includes(window.location.hostname) &&
    loopback.includes(configured.hostname)
  ) {
    configured.hostname = window.location.hostname;
  }
  return configured.origin;
}

const API_URL = apiBase();

/** Socket.IO reads a path as a namespace, so behind the same address it takes the page's own. */
export const socketUrl = API_URL.startsWith('/') ? undefined : API_URL;

/** For fetches made on the web server, which has no page address to resolve a path against. */
export const serverApiUrl = API_URL.startsWith('/')
  ? (process.env.API_INTERNAL_URL ?? 'http://localhost:4000')
  : API_URL;

export interface AnswerError {
  questionId: string;
  code: 'unknown' | 'invalid' | 'too-long' | 'too-many-files' | 'too-many-picks' | 'required';
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly answerErrors: AnswerError[] = [],
    readonly code?: string,
  ) {
    super(message);
  }
}

export const apiUrl = API_URL;

/** Also used before a design is made, when the page already knows the turns are too few. */
export const dailyLimitMessage = (needed?: number, remaining?: number) =>
  needed && needed > 1 && remaining
    ? `Mẫu này cần ${needed} lượt AI nhưng hôm nay bạn chỉ còn ${remaining}. Lượt mới có lúc 00:00. Bạn vẫn có thể nhờ designer.`
    : 'Bạn đã hết lượt AI hôm nay. Lượt mới có lúc 00:00. Bạn vẫn có thể nhờ designer.';

/** The login lives in an httpOnly cookie that the API sets; the page never sees the token. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    // A form (FormData) sets its own multipart type with the boundary.
    headers: typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {},
  }).catch(() => {
    throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra API đã chạy chưa rồi thử lại.');
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(
      body?.code === 'prompt-rejected'
        ? promptRejectedMessage(body.reason, body.questionId)
        : body?.code === 'daily-limit'
          ? dailyLimitMessage(body.needed, body.remaining)
          : `Máy chủ từ chối yêu cầu (mã ${res.status}).`,
      res.status,
      body?.errors,
      body?.code,
    );
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
