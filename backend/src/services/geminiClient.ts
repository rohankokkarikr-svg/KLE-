import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';

const FALLBACK_FLASH_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
  'gemini-3.5-flash',
];

const UNHEALTHY_COOLDOWN_MS = 3 * 60 * 1000;
const unhealthyUntil = new Map<string, number>();

let cachedClient: GoogleGenAI | null = null;

/**
 * Returns the shared server-side GoogleGenAI SDK client.
 */
export function getGeminiClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'GEMINI_API_KEY must be configured in backend/.env to use AI features.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
}

/**
 * Ordered list of chat/generation model names starting with GEMINI_CHAT_MODEL,
 * prioritizing currently healthy verified Flash fallbacks when a model hits 503/429.
 */
export function getGeminiModelCandidates(primaryModel = env.GEMINI_CHAT_MODEL): string[] {
  const seen = new Set<string>();
  const ordered = [primaryModel, ...FALLBACK_FLASH_MODELS];
  const unique: string[] = [];
  for (const model of ordered) {
    const clean = model.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
    }
  }

  if (env.NODE_ENV === 'test') {
    return unique;
  }

  const now = Date.now();
  const healthy = unique.filter((m) => (unhealthyUntil.get(m) ?? 0) <= now);
  return healthy.length > 0 ? healthy : unique;
}

/**
 * Extracts HTTP status code from @google/genai SDK errors when available.
 */
export function extractGeminiErrorStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const candidate = err as { status?: unknown; code?: unknown };
  if (typeof candidate.status === 'number') return candidate.status;
  if (typeof candidate.code === 'number') return candidate.code;
  return null;
}

function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name ?? '';
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return name === 'AbortError' || msg.includes('abort') || msg.includes('timeout');
}

function isRetryableModelError(err: unknown): boolean {
  if (isAbortOrTimeoutError(err)) return true;
  const status = extractGeminiErrorStatus(err);
  if (status === 429 || status === 404 || status === 500 || status === 502 || status === 503) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('high demand') ||
    msg.includes('unavailable') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit')
  );
}

/**
 * Maps raw Gemini SDK upstream failures into user-friendly AppError instances
 * so transient outages never surface as generic 500 internal errors.
 */
export function toFriendlyGeminiAppError(err: unknown): AppError {
  if (err instanceof AppError) {
    return err;
  }
  if (isAbortOrTimeoutError(err)) {
    return new AppError(
      504,
      'AI_TIMEOUT',
      'AI service took too long to respond. Please try again.'
    );
  }
  const status = extractGeminiErrorStatus(err);
  if (status === 429) {
    return new AppError(
      429,
      'AI_RATE_LIMITED',
      'AI request rate limit reached temporarily. Please wait a few seconds and try again.'
    );
  }
  if (status === 503 || status === 502 || status === 500 || status === 404) {
    return new AppError(
      503,
      'AI_SERVICE_UNAVAILABLE',
      'Google Gemini AI is temporarily busy due to high demand. Please try again in a few seconds.'
    );
  }
  const detail = err instanceof Error ? err.message : 'AI service error';
  return new AppError(502, 'AI_UPSTREAM_ERROR', `AI generation failed: ${detail}`);
}

/**
 * Executes a Gemini operation trying healthy models first and automatically
 * cooling down & failing over on 503/429/404 spikes or slow connects.
 */
export async function callGeminiWithFallback<T>(
  operation: (ai: GoogleGenAI, model: string, abortSignal?: AbortSignal) => Promise<T>,
  primaryModel = env.GEMINI_CHAT_MODEL,
  timeoutMs = 12_000
): Promise<{ data: T; modelUsed: string }> {
  const ai = getGeminiClient();
  const candidates = getGeminiModelCandidates(primaryModel);
  let lastError: unknown = null;

  for (let idx = 0; idx < candidates.length; idx++) {
    const model = candidates[idx]!;
    const useTimeout = env.NODE_ENV !== 'test' && timeoutMs > 0;
    const controller = useTimeout ? new AbortController() : null;
    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

    try {
      const data = await operation(ai, model, controller?.signal);
      unhealthyUntil.delete(model);
      return { data, modelUsed: model };
    } catch (err) {
      lastError = err;
      const retryable = isRetryableModelError(err);
      if (retryable && env.NODE_ENV !== 'test') {
        unhealthyUntil.set(model, Date.now() + UNHEALTHY_COOLDOWN_MS);
      }
      if (!retryable || idx === candidates.length - 1) {
        throw toFriendlyGeminiAppError(err);
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  throw toFriendlyGeminiAppError(lastError);
}
