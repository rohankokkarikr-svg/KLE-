import mammoth from 'mammoth';
import { AppError } from '../utils/http.js';

export interface ExtractedSegment {
  pageNumber: number | null;
  sectionTitle: string | null;
  text: string;
}

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

export function validateUploadedFile(file: Express.Multer.File | undefined): {
  kind: 'pdf' | 'docx' | 'txt';
  safeFileName: string;
} {
  if (!file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please select a PDF, DOCX, or TXT file to upload.');
  }

  const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
  const buf = file.buffer;

  if (!buf || buf.length === 0) {
    throw new AppError(400, 'EMPTY_FILE', 'Uploaded file is empty.');
  }

  // Magic-byte validation to block renamed or spoofed binaries
  if (ext === 'pdf' || file.mimetype === 'application/pdf') {
    const header = buf.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new AppError(400, 'INVALID_FILE_CONTENT', 'File does not appear to be a valid PDF.');
    }
    return { kind: 'pdf', safeFileName: sanitizeFileName(file.originalname) };
  }

  if (
    ext === 'docx' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      throw new AppError(400, 'INVALID_FILE_CONTENT', 'File does not appear to be a valid DOCX archive.');
    }
    return { kind: 'docx', safeFileName: sanitizeFileName(file.originalname) };
  }

  if (ext === 'txt' || file.mimetype === 'text/plain') {
    if (buf.includes(0x00)) {
      throw new AppError(400, 'INVALID_FILE_CONTENT', 'Text file contains invalid binary bytes.');
    }
    return { kind: 'txt', safeFileName: sanitizeFileName(file.originalname) };
  }

  throw new AppError(
    400,
    'UNSUPPORTED_FILE_TYPE',
    'Only PDF, DOCX, and TXT files are supported for knowledge ingestion.'
  );
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 120) || 'document';
}

function detectHeading(lines: string[], fallbackHeading: string | null): string | null {
  for (const line of lines.slice(0, 6)) {
    const trimmed = line.trim();
    if (trimmed.length < 3 || trimmed.length > 90) continue;

    if (
      /^#{1,4}\s+/.test(trimmed) ||
      /^(section|unit|module|chapter|semester|rule|part)\s+[a-z0-9ivx-]+/i.test(trimmed) ||
      /^\d+(\.\d+)*[.)]\s+[A-Z]/.test(trimmed) ||
      (/^[A-Z][A-Z0-9\s,&:/()-]{4,}$/.test(trimmed) && !trimmed.endsWith('.'))
    ) {
      return trimmed.replace(/^#+\s*/, '');
    }
  }
  return fallbackHeading;
}

async function extractPdfSegments(buffer: Buffer): Promise<ExtractedSegment[]> {
  const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;

  const segments: ExtractedSegment[] = [];
  let currentSection: string | null = null;

  try {
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();

      const lines: string[] = [];
      let currentLine = '';

      for (const rawItem of textContent.items) {
        if (!('str' in rawItem)) continue;
        const item = rawItem as { str: string; hasEOL?: boolean };
        const piece = item.str;
        currentLine += (currentLine && piece && !currentLine.endsWith(' ') ? ' ' : '') + piece;
        if (item.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = '';
        }
      }
      if (currentLine.trim()) {
        lines.push(currentLine.trim());
      }

      const pageText = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
      if (!pageText) continue;

      currentSection = detectHeading(lines, currentSection);
      segments.push({
        pageNumber: pageNum,
        sectionTitle: currentSection,
        text: pageText,
      });
    }
  } finally {
    await pdf.cleanup();
    await loadingTask.destroy();
  }

  return segments;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractDocxSegments(buffer: Buffer): Promise<ExtractedSegment[]> {
  const htmlResult = await mammoth.convertToHtml({ buffer });
  const html = htmlResult.value;

  const headingRegex = /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi;
  const matches = [...html.matchAll(headingRegex)];

  if (matches.length === 0) {
    const raw = await mammoth.extractRawText({ buffer });
    const text = raw.value.trim();
    return text ? [{ pageNumber: null, sectionTitle: null, text }] : [];
  }

  const segments: ExtractedSegment[] = [];
  let lastIndex = 0;
  let currentSection: string | null = null;

  for (const match of matches) {
    const matchIndex = match.index ?? 0;
    const before = stripHtmlToText(html.slice(lastIndex, matchIndex));
    if (before) {
      segments.push({
        pageNumber: null,
        sectionTitle: currentSection,
        text: before,
      });
    }
    currentSection = stripHtmlToText(match[1] ?? '') || currentSection;
    lastIndex = matchIndex + match[0].length;
  }

  const trailing = stripHtmlToText(html.slice(lastIndex));
  if (trailing) {
    segments.push({
      pageNumber: null,
      sectionTitle: currentSection,
      text: trailing,
    });
  }

  return segments;
}

function extractTextSegments(buffer: Buffer): ExtractedSegment[] {
  const text = buffer.toString('utf8').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const lines = text.split('\n');
  const segments: ExtractedSegment[] = [];
  let currentSection: string | null = null;
  let bucket: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    const isMarkdownHeading = /^#{1,4}\s+.+/.test(trimmed);
    const isCapsHeading =
      trimmed.length >= 4 &&
      trimmed.length <= 80 &&
      /^[A-Z][A-Z0-9\s,&:/()-]+$/.test(trimmed) &&
      !trimmed.endsWith('.');

    if (isMarkdownHeading || isCapsHeading) {
      if (bucket.join('\n').trim()) {
        segments.push({
          pageNumber: null,
          sectionTitle: currentSection,
          text: bucket.join('\n').trim(),
        });
        bucket = [];
      }
      currentSection = trimmed.replace(/^#+\s*/, '');
    } else {
      bucket.push(line);
    }
  }

  if (bucket.join('\n').trim()) {
    segments.push({
      pageNumber: null,
      sectionTitle: currentSection,
      text: bucket.join('\n').trim(),
    });
  }

  return segments;
}

export async function extractDocumentSegments(
  buffer: Buffer,
  kind: 'pdf' | 'docx' | 'txt'
): Promise<ExtractedSegment[]> {
  let segments: ExtractedSegment[];

  if (kind === 'pdf') {
    segments = await extractPdfSegments(buffer);
  } else if (kind === 'docx') {
    segments = await extractDocxSegments(buffer);
  } else {
    segments = extractTextSegments(buffer);
  }

  if (segments.length === 0) {
    throw new AppError(
      422,
      'NO_EXTRACTABLE_TEXT',
      'No readable text could be extracted from this document. If this is a scanned image PDF, please run OCR before uploading.'
    );
  }

  return segments;
}
