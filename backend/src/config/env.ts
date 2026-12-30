import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (
    trimmed === '' ||
    trimmed.includes('your-project-ref') ||
    trimmed.startsWith('your_') ||
    trimmed.startsWith('sb_publishable_your')
  ) {
    return undefined;
  }
  return trimmed;
};

const optionalEnvString = (minLength = 1) =>
  z.preprocess(emptyToUndefined, z.string().min(minLength).optional());

const optionalEnvUrl = () =>
  z.preprocess(emptyToUndefined, z.string().url().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  SUPABASE_URL: optionalEnvUrl(),
  SUPABASE_PUBLISHABLE_KEY: optionalEnvString(10),
  SUPABASE_ANON_KEY: optionalEnvString(10),
  SUPABASE_SERVICE_ROLE_KEY: optionalEnvString(10),
  GEMINI_API_KEY: optionalEnvString(10),
  GEMINI_CHAT_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-001'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed');
}

const raw = parsed.data;
const publicSupabaseKey = raw.SUPABASE_PUBLISHABLE_KEY ?? raw.SUPABASE_ANON_KEY;

export const env = {
  ...raw,
  SUPABASE_PUBLIC_KEY: publicSupabaseKey,
  isSupabaseConfigured: Boolean(raw.SUPABASE_URL && publicSupabaseKey),
  isSupabaseAdminConfigured: Boolean(raw.SUPABASE_URL && raw.SUPABASE_SERVICE_ROLE_KEY),
  isGeminiConfigured: Boolean(raw.GEMINI_API_KEY),
};
