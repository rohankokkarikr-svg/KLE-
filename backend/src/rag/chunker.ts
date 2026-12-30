import type { ExtractedSegment } from './extractor.js';

export interface TextChunk {
  chunkIndex: number;
  pageNumber: number | null;
  sectionTitle: string | null;
  chunkContent: string;
  tokenCount: number;
}

function splitParagraphIntoPieces(text: string, maxChars: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const sentences = clean.split(/(?<=[.!?])\s+/);
  const pieces: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      if (current) {
        pieces.push(current.trim());
        current = '';
      }
      // Hard word-boundary split for unusually long unbroken text
      const words = sentence.split(/\s+/);
      let wordBuf = '';
      for (const word of words) {
        if ((wordBuf + ' ' + word).trim().length > maxChars) {
          if (wordBuf) pieces.push(wordBuf.trim());
          wordBuf = word;
        } else {
          wordBuf = wordBuf ? `${wordBuf} ${word}` : word;
        }
      }
      if (wordBuf) pieces.push(wordBuf.trim());
      continue;
    }

    if ((current + ' ' + sentence).trim().length > maxChars) {
      if (current) pieces.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current.trim()) {
    pieces.push(current.trim());
  }

  return pieces;
}

export function chunkExtractedSegments(
  segments: ExtractedSegment[],
  chunkSize = 800,
  chunkOverlap = 150
): TextChunk[] {
  const safeSize = Math.max(200, Math.min(4000, chunkSize));
  const safeOverlap = Math.max(0, Math.min(safeSize - 50, chunkOverlap));

  const chunks: TextChunk[] = [];
  let chunkIndex = 0;

  for (const segment of segments) {
    const paragraphs = segment.text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    const atomicBlocks = paragraphs.flatMap((p) => splitParagraphIntoPieces(p, safeSize));
    let buffer = '';

    for (const block of atomicBlocks) {
      const candidate = buffer ? `${buffer}\n\n${block}` : block;
      if (candidate.length <= safeSize) {
        buffer = candidate;
        continue;
      }

      if (buffer.trim()) {
        const content = buffer.trim();
        chunks.push({
          chunkIndex: chunkIndex++,
          pageNumber: segment.pageNumber,
          sectionTitle: segment.sectionTitle,
          chunkContent: content,
          tokenCount: Math.ceil(content.length / 4),
        });
      }

      if (safeOverlap > 0 && buffer.length > 0) {
        const tail = buffer.slice(Math.max(0, buffer.length - safeOverlap)).trim();
        const overlapPrefix = tail.includes(' ') ? tail.slice(tail.indexOf(' ') + 1) : tail;
        const combined = overlapPrefix ? `${overlapPrefix} ${block}` : block;
        buffer = combined.length <= safeSize ? combined : block;
      } else {
        buffer = block;
      }
    }

    if (buffer.trim()) {
      const content = buffer.trim();
      chunks.push({
        chunkIndex: chunkIndex++,
        pageNumber: segment.pageNumber,
        sectionTitle: segment.sectionTitle,
        chunkContent: content,
        tokenCount: Math.ceil(content.length / 4),
      });
    }
  }

  return chunks;
}
