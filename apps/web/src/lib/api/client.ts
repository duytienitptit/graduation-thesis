const CONFIGURED_API = new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000');

// On this machine, call the API on the same loopback name as the page (localhost or 127.0.0.1),
// so each name keeps its own login cookie: a customer in one tab, an admin in another.
const LOOPBACK = ['localhost', '127.0.0.1'];

if (
  typeof window !== 'undefined' &&
  LOOPBACK.includes(window.location.hostname) &&
  LOOPBACK.includes(CONFIGURED_API.hostname)
) {
  CONFIGURED_API.hostname = window.location.hostname;
}

const API_URL = CONFIGURED_API.origin;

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
      `Máy chủ từ chối yêu cầu (mã ${res.status}).`,
      res.status,
      body?.errors,
      body?.code,
    );
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
