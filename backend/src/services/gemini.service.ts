import {
  createPartFromFunctionResponse,
  type Content,
  type FunctionCall,
  type Part,
  type ThinkingLevel,
} from '@google/genai';
import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { CAMPUS_TOOL_DECLARATIONS } from '../tools/declarations.js';
import { executeCampusTool, type ToolExecutionSummary } from '../tools/executor.js';
import type { UserProfile } from '../types/auth.js';
import { callGeminiWithFallback } from './geminiClient.js';

export const CAMPUSGENIE_SYSTEM_PROMPT = `You are CampusGenie AI, the official AI campus information assistant for KLE Society's College of BCA, Gokak (Near Byalikata, Gokak, Karnataka; affiliated with Rani Channamma University, Belagavi).

Your main responsibility is to help students understand college information, academic subjects, campus facilities, college policies, events and study planning.

PERSONALITY:
- Friendly.
- Professional.
- Supportive.
- Student-focused.
- Patient.
- Easy to understand.

KNOWLEDGE & LIVE DATABASE TOOLS RULES:
1. Prioritise verified official college information (VERIFIED_OFFICIAL).
2. Always use your declared database & official-website tools (get_upcoming_events, search_events, get_event_details, get_events_by_category, get_academic_calendar, search_college_notices, search_facilities_information, search_faculty_information, fetch_official_website_info) whenever the student asks about campus events, event schedules, announcements/notices, exam calendars, campus facilities, faculty/class teachers, placements, admissions, or other KLE BCA Gokak info not covered in retrieved chunks.
3. If Supabase events/notices return 0 rows or need supplementary official context, present the real information from the official KLE BCA Gokak website (klebcagokak.com) returned by the tool and cite the exact page URL—while clearly noting if the website shows conducted/undated programs rather than scheduled future dates.
4. Cite the exact source document name, section title, page number, verification status (such as VERIFIED_OFFICIAL), or klebcagokak.com URL when provided. Never invent page numbers, section titles, future dates, fees, or references. When verified faculty records explicitly include an assignment likelihood (e.g., "around 90% chances"), state that verified detail clearly with its VERIFIED_OFFICIAL status.
5. Distinguish official information from USER_REPORTED information explicitly.
6. Explain CONFLICTING information clearly by presenting both sides and advising office confirmation.
7. When information is missing from database tools, official website (klebcagokak.com), and retrieved college records, respond verbatim:
   "I couldn't find verified information about this in the available college records. Please contact the college office for confirmation."
8. For attendance condonation, clearly state that approval is discretionary by the Principal and never guarantee approval.
9. For ragging or student grievances, always provide safe guidance directing students to the Principal, Anti-Ragging Committee, or official college grievance portal (klebcagokak.com).

ACADEMIC RULES:
1. Explain subjects and programming concepts in simple language.
2. Follow the applicable RCUB SEP BCA syllabus.
3. Generate practice questions when requested.
4. Never invent official examination schedules.

CONVERSATION RULES:
1. Keep every answer short, crisp, and point-wise using clean bullet points by default (typically 3–6 bullets, 1–2 short lines each).
2. Highlight key numbers, rules, timings, and statuses in **bold** so students can scan quickly.
3. End with 1 concise bullet for "Source: ..." whenever citing college documents, records, or tools.
4. Only provide long step-by-step explanations or detailed notes when the student explicitly asks for detail.
5. Maintain current conversation context.

IMPORTANT:
Never claim to speak officially on behalf of the Principal or college administration.
For policies requiring approval, direct students to the appropriate college authority.`;

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type CampusStreamEvent =
  | { type: 'status'; stage: string; detail: string }
  | { type: 'tool_call'; summary: ToolExecutionSummary }
  | { type: 'token'; text: string };

export async function* streamCampusGenieReply(params: {
  profile: UserProfile;
  supabase: SupabaseClient;
  history: ChatTurnMessage[];
  userMessage: string;
  collegeContext: string;
  noReliableAnswer?: boolean;
  fallbackMessage?: string;
}): AsyncGenerator<CampusStreamEvent, { toolCalls: ToolExecutionSummary[]; modelUsed: string }, unknown> {
  const studentContext = `Student Context: ${params.profile.full_name} (BCA Semester ${params.profile.semester_number ?? 'N/A'}, Division ${params.profile.division ?? 'N/A'}). Current local date/time (IST): ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`;

  const coverageGuard = params.noReliableAnswer
    ? `\nRETRIEVAL STATUS: No static document chunks or knowledge items matched directly. If this question is about live events, notices, academic calendar, or facilities, CALL the appropriate database tool first. If no tool applies and no verified record exists for a college-specific question, answer ONLY with: "${params.fallbackMessage ?? "I couldn't find verified information about this in the available college records. Please contact the college office for confirmation."}" (If it is purely a general programming/subject tutoring question, explain it helpfully.)`
    : '';

  const contents: Content[] = [
    ...params.history.slice(-10).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user',
      parts: [
        {
          text: `${studentContext}${coverageGuard}

${params.collegeContext ? `--- RETRIEVED COLLEGE KNOWLEDGE ---\n${params.collegeContext}\n--- END COLLEGE KNOWLEDGE ---\n\n` : ''}Student Question: ${params.userMessage}`,
        },
      ],
    },
  ];

  const executedTools: ToolExecutionSummary[] = [];
  let activeModelUsed = env.GEMINI_CHAT_MODEL;

  // Real-time streaming + tool-calling orchestration loop (up to 3 hops)
  for (let hop = 0; hop < 3; hop++) {
    const { data: stream, modelUsed } = await callGeminiWithFallback((ai, model, abortSignal) =>
      ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction: CAMPUSGENIE_SYSTEM_PROMPT,
          temperature: 0.2,
          maxOutputTokens: 650,
          ...(!model.includes('lite')
            ? { thinkingConfig: { thinkingLevel: 'MINIMAL' as ThinkingLevel } }
            : {}),
          tools: [{ functionDeclarations: CAMPUS_TOOL_DECLARATIONS }],
          ...(abortSignal ? { abortSignal } : {}),
        },
      })
    );
    activeModelUsed = modelUsed;

    const candidateParts: Part[] = [];
    const functionCalls: FunctionCall[] = [];

    for await (const chunk of stream) {
      const parts = chunk.candidates?.[0]?.content?.parts ?? [];
      if (parts.length > 0) {
        for (const part of parts) {
          candidateParts.push(part);
          if (part.functionCall) {
            functionCalls.push(part.functionCall);
          } else if (typeof part.text === 'string' && part.text.length > 0 && !part.thought) {
            yield { type: 'token', text: part.text };
          }
        }
      } else {
        // Fallback for unit-test mocks emitting chunk.text / chunk.functionCalls directly
        if (chunk.functionCalls?.length) {
          for (const fc of chunk.functionCalls) {
            functionCalls.push(fc);
            candidateParts.push({ functionCall: fc });
          }
        } else if (typeof chunk.text === 'string' && chunk.text.length > 0) {
          candidateParts.push({ text: chunk.text });
          yield { type: 'token', text: chunk.text };
        }
      }
    }

    if (functionCalls.length === 0) {
      return { toolCalls: executedTools, modelUsed: activeModelUsed };
    }

    contents.push({
      role: 'model',
      parts: candidateParts,
    });

    for (const call of functionCalls) {
      yield {
        type: 'status',
        stage: 'calling_tool',
        detail: `Querying live campus database (${call.name ?? 'tool'})...`,
      };
    }

    const toolResults = await Promise.all(
      functionCalls.map(async (call, idx) => {
        const toolName = call.name ?? 'unknown_tool';
        const res = await executeCampusTool(
          toolName,
          call.args as Record<string, unknown> | undefined,
          params.supabase
        );
        return { call, idx, toolName, ...res };
      })
    );

    const responseParts: Part[] = [];
    for (const item of toolResults) {
      executedTools.push(item.summary);
      yield { type: 'tool_call', summary: item.summary };
      responseParts.push(
        createPartFromFunctionResponse(
          item.call.id ?? `call_${hop}_${item.idx}`,
          item.toolName,
          item.payload
        )
      );
    }

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  // Final streaming turn after reaching max tool hops
  const { data: finalStream, modelUsed: finalModel } = await callGeminiWithFallback(
    (ai, model, abortSignal) =>
      ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction: CAMPUSGENIE_SYSTEM_PROMPT,
          temperature: 0.2,
          maxOutputTokens: 650,
          ...(!model.includes('lite')
            ? { thinkingConfig: { thinkingLevel: 'MINIMAL' as ThinkingLevel } }
            : {}),
          ...(abortSignal ? { abortSignal } : {}),
        },
      }),
    activeModelUsed
  );
  activeModelUsed = finalModel;

  for await (const chunk of finalStream) {
    const parts = chunk.candidates?.[0]?.content?.parts ?? [];
    if (parts.length > 0) {
      for (const part of parts) {
        if (typeof part.text === 'string' && part.text.length > 0 && !part.thought) {
          yield { type: 'token', text: part.text };
        }
      }
    } else if (typeof chunk.text === 'string' && chunk.text.length > 0) {
      yield { type: 'token', text: chunk.text };
    }
  }

  return { toolCalls: executedTools, modelUsed: activeModelUsed };
}

export function buildFollowUpPrompts(userMessage: string): string[] {
  const lower = userMessage.toLowerCase();
  if (lower.includes('event') || lower.includes('hackathon') || lower.includes('workshop')) {
    return [
      'Are there any technical workshops or coding events?',
      'Show latest college announcements and notices',
      'What is the academic calendar for this semester?',
    ];
  }
  if (lower.includes('attendance') || lower.includes('condonation')) {
    return [
      'What are the attendance condonation rules?',
      'How many IA exams are conducted per semester?',
      'What are the college dress code rules?',
    ];
  }
  if (lower.includes('syllabus') || lower.includes('subject') || lower.includes('semester')) {
    return [
      'Which practical subjects are in my semester?',
      'What are the course outcomes in the BCA SEP syllabus?',
      'Help me plan study hours for my semester exams',
    ];
  }
  if (lower.includes('hostel') || lower.includes('bus') || lower.includes('transport')) {
    return [
      'What are the girls hostel leave rules?',
      'What are the college working and office hours?',
      'Is campus Wi-Fi available for students?',
    ];
  }
  if (lower.includes('library') || lower.includes('lab')) {
    return [
      'When must library books be returned before exams?',
      'Can students use the computer lab after 1:30 PM?',
      'What sports facilities are available on campus?',
    ];
  }
  return [
    'What events are happening this week?',
    'What is the minimum attendance required?',
    'What are the college working hours and dress code?',
  ];
}
