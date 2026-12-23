const TOKEN_KEY = 'book_app_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

function extractErrorMessage(data: any): string {
  if (!data) return 'Request failed';
  if (typeof data.error === 'string') return data.error;

  // @hono/zod-validator returns { error: { issues: [{ message }] } }
  const firstIssue = data.error?.issues?.[0]?.message;
  if (typeof firstIssue === 'string') return firstIssue;

  if (typeof data.message === 'string') return data.message;
  return 'Request failed';
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new Error(extractErrorMessage(data));
  }
  return data as T;
}