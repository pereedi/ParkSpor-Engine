import { ApiErrorEnvelope, AuthSessionResponse } from '../types/api';

const API_BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:3000'
).replace(/\/$/, '');

const ACCESS_TOKEN_KEY = 'parkspot_access_token';
const REFRESH_TOKEN_KEY = 'parkspot_refresh_token';

export class ApiClientError extends Error {
  statusCode: number;
  details: string[];

  constructor(statusCode: number, message: string | string[]) {
    const list = Array.isArray(message) ? message : [message];
    super(list.join(', '));
    this.statusCode = statusCode;
    this.details = list;
  }
}

export function getStoredTokens(): {
  accessToken: string | null;
  refreshToken: string | null;
} {
  return {
    accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(
  accessToken: string | null,
  refreshToken: string | null,
): void {
  if (accessToken) {
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  } else {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
  if (refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } else {
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) {
          setStoredTokens(null, null);
          return null;
        }
        const data = (await res.json()) as AuthSessionResponse;
        setStoredTokens(data.accessToken, data.refreshToken);
        return data.accessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  isMultipart?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, auth = true, isMultipart = false } = options;

  const buildHeaders = (token: string | null): HeadersInit => {
    const headers: Record<string, string> = {};
    if (!isMultipart && body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth && token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  };

  const { accessToken } = getStoredTokens();
  const payload =
    body === undefined
      ? undefined
      : isMultipart
        ? (body as FormData)
        : JSON.stringify(body);

  let response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: buildHeaders(accessToken),
    body: payload,
  });

  if (response.status === 401 && auth && accessToken) {
    const newToken = await attemptTokenRefresh();
    if (newToken) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers: buildHeaders(newToken),
        body: payload,
      });
    }
  }

  if (!response.ok) {
    let errBody: Partial<ApiErrorEnvelope> = {};
    try {
      errBody = (await response.json()) as Partial<ApiErrorEnvelope>;
    } catch {
      // Non-JSON error response
    }
    throw new ApiClientError(
      response.status,
      errBody.message || response.statusText || 'Request failed',
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
