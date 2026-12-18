function getApiBase() {
  const configured = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host && host !== 'localhost' && configured.includes('localhost')) {
      return configured.replace('localhost', host);
    }
  }
  return configured;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function getStoredTokens() {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null };
  return {
    accessToken: localStorage.getItem('re_access_token'),
    refreshToken: localStorage.getItem('re_refresh_token'),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('re_access_token', accessToken);
  localStorage.setItem('re_refresh_token', refreshToken);
}

export function clearStoredTokens() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('re_access_token');
  localStorage.removeItem('re_refresh_token');
}

async function tryRefreshToken(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;
  try {
    const res = await fetch(`${getApiBase()}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) {
      clearStoredTokens();
      return null;
    }
    const data = await res.json();
    setStoredTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOnAuth = true,
): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers: Record<string, string> = {
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

    const res = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers,
    });

  if (res.status === 401 && retryOnAuth) {
    const newAccess = await tryRefreshToken();
    if (newAccess) {
      return apiFetch<T>(path, options, false);
    }
  }

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      msg = Array.isArray(errBody.message) ? errBody.message.join(', ') : errBody.message || msg;
    } catch {
      // ignore json parse error
    }
    throw new ApiError(msg, res.status);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    return (await res.text()) as unknown as T;
  }

  return res.json();
}

export async function apiDownloadBlob(path: string, retryOnAuth = true): Promise<Blob> {
  const { accessToken } = getStoredTokens();
  const headers: Record<string, string> = {};
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${getApiBase()}${path}`, { headers });
  if (res.status === 401 && retryOnAuth) {
    const newAccess = await tryRefreshToken();
    if (newAccess) {
      return apiDownloadBlob(path, false);
    }
  }
  if (!res.ok) {
    throw new ApiError(`Download failed (${res.status})`, res.status);
  }
  return res.blob();
}
