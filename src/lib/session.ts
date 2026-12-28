// Browser side of the store admin sign-in. The session lives in an HttpOnly cookie
// that the server sets, so nothing secret is kept in the page.

export interface AdminSessionStatus {
  configured: boolean;
  authenticated: boolean;
  username?: string;
}

/** Asks the server whether admin sign-in is set up and whether this browser is signed in. */
export async function getAdminSession(): Promise<AdminSessionStatus> {
  const res = await fetch('/api/admin/session', { credentials: 'same-origin', cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Unable to check admin sign-in right now.');
  }
  const data = (await res.json()) as Partial<AdminSessionStatus>;
  return {
    configured: data.configured === true,
    authenticated: data.authenticated === true,
    username: typeof data.username === 'string' ? data.username : undefined,
  };
}

/** Signs in with the store's admin username and password. Throws with the server's message on failure. */
export async function loginAdmin(username: string, password: string): Promise<{ username: string }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ username, password }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: unknown; username?: unknown };
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' && data.error ? data.error : 'Invalid username or password.');
  }
  return { username: typeof data.username === 'string' ? data.username : username.trim() };
}

/** Ends the admin session on the server, which clears the cookie. */
export async function logOut(): Promise<void> {
  try {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
  } catch {
    // If the request fails, the session still expires on its own (12 hours).
  }
}

/** fetch for admin APIs. Sends the session cookie; the server answers 401 when signed out. */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, credentials: 'same-origin' });
}
