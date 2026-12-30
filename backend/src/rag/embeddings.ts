import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { AppError } from '../utils/http.js';

export const EMBEDDING_DIMENSION = 768;

let cachedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'GEMINI_API_KEY must be configured in backend/.env for RAG embeddings.'
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedAi;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const ai = getAiClient();
  const response = await ai.models.embedContent({
    model: env.GEMINI_EMBEDDING_MODEL,
    contents: text,
    config: {
      outputDimensionality: EMBEDDING_DIMENSION,
    },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length !== EMBEDDING_DIMENSION) {
    throw new AppError(
      502,
      'EMBEDDING_FAILED',
      `Unexpected embedding vector returned (expected ${EMBEDDING_DIMENSION} dimensions).`
    );
  }

  return values;
}

export async function generateChunkEmbeddings(
  texts: string[],
  concurrency = 5
): Promise<number[][]> {
  const ai = getAiClient();
  const results: number[][] = [];

  for (let i = 0; i < texts.length; i += concurrency) {
    const slice = texts.slice(i, i + concurrency);
    const response = await ai.models.embedContent({
      model: env.GEMINI_EMBEDDING_MODEL,
      contents: slice,
      config: {
        outputDimensionality: EMBEDDING_DIMENSION,
      },
    });

    if (response.embeddings && response.embeddings.length === slice.length) {
      for (const item of response.embeddings) {
        if (!item.values || item.values.length !== EMBEDDING_DIMENSION) {
          throw new AppError(
            502,
            'EMBEDDING_FAILED',
            `Unexpected embedding vector returned (expected ${EMBEDDING_DIMENSION} dimensions).`
          );
        }
        results.push(item.values);
      }
    } else {
      const vectors = await Promise.all(slice.map((t) => generateEmbedding(t)));
      results.push(...vectors);
    }
  }

  return results;
}
