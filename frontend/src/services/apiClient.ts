import { getSupabaseClient, isSupabaseEnvReady } from '../lib/supabaseClient';

const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function getBearerHeader(): Promise<Record<string, string>> {
  if (!isSupabaseEnvReady) {
    return {};
  }
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requireAuthHeader = true
): Promise<T> {
  const authHeader = requireAuthHeader ? await getBearerHeader() : {};
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...authHeader,
    ...(options.headers ?? {}),
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new ApiError(
      response.status,
      json?.error?.code ?? 'REQUEST_FAILED',
      json?.error?.message ?? `Request failed with status ${response.status}`
    );
  }

  return json.data as T;
}

export async function apiUpload<T>(path: string, formData: FormData): Promise<T> {
  const authHeader = await getBearerHeader();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      ...authHeader,
    },
    body: formData,
  });

  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.success) {
    throw new ApiError(
      response.status,
      json?.error?.code ?? 'UPLOAD_FAILED',
      json?.error?.message ?? `Upload failed with status ${response.status}`
    );
  }

  return json.data as T;
}

export async function streamSseRequest(
  path: string,
  body: Record<string, unknown>,
  onEvent: (event: string, data: unknown) => void,
  signal?: AbortSignal
): Promise<void> {
  const authHeader = await getBearerHeader();
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      errJson?.error?.code ?? 'STREAM_FAILED',
      errJson?.error?.message ?? 'Streaming request failed'
    );
  }

  if (!response.body) {
    throw new ApiError(500, 'EMPTY_STREAM', 'Readable stream missing from server response.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      if (!frame.trim()) continue;
      let eventName = 'message';
      let dataLine = '';

      for (const line of frame.split('\n')) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLine += line.slice(5).trim();
        }
      }

      if (dataLine) {
        try {
          onEvent(eventName, JSON.parse(dataLine));
        } catch {
          onEvent(eventName, dataLine);
        }
      }
    }
  }
}
