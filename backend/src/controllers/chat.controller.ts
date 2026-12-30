import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { searchCollegeKnowledge } from '../rag/retriever.js';
import {
  buildFollowUpPrompts,
  streamCampusGenieReply,
  type ChatTurnMessage,
} from '../services/gemini.service.js';
import { toFriendlyGeminiAppError } from '../services/geminiClient.js';
import { AppError, sendSuccess } from '../utils/http.js';

function writeSseEvent(res: Response, event: string, payload: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function deriveTitle(message: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  return clean.length > 52 ? `${clean.slice(0, 49)}...` : clean || 'New Campus Chat';
}

export async function listConversations(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { data, error } = await auth.supabase
      .from('conversations')
      .select('id, title, last_message_at, is_archived, created_at, updated_at')
      .eq('user_id', auth.userId)
      .order('last_message_at', { ascending: false });

    if (error) {
      throw new AppError(500, 'CHAT_FETCH_FAILED', error.message);
    }

    sendSuccess(res, { conversations: data ?? [] });
  } catch (error) {
    next(error);
  }
}

export async function createConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { title } = req.body as { title?: string };

    const { data, error } = await auth.supabase
      .from('conversations')
      .insert({
        user_id: auth.userId,
        title: title?.trim() || 'New Campus Chat',
      })
      .select('id, title, last_message_at, is_archived, created_at, updated_at')
      .single();

    if (error || !data) {
      throw new AppError(400, 'CONVERSATION_CREATE_FAILED', error?.message ?? 'Could not create conversation.');
    }

    sendSuccess(res, { conversation: data }, 201);
  } catch (error) {
    next(error);
  }
}

export async function getConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data: conversation, error: convError } = await auth.supabase
      .from('conversations')
      .select('id, title, last_message_at, is_archived, created_at, updated_at')
      .eq('id', id)
      .eq('user_id', auth.userId)
      .single();

    if (convError || !conversation) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    const { data: messages, error: msgError } = await auth.supabase
      .from('messages')
      .select('id, role, content, citations, tool_calls, suggested_prompts, model_name, created_at')
      .eq('conversation_id', id)
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: true });

    if (msgError) {
      throw new AppError(500, 'MESSAGES_FETCH_FAILED', msgError.message);
    }

    sendSuccess(res, { conversation, messages: messages ?? [] });
  } catch (error) {
    next(error);
  }
}

export async function updateConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const updates = req.body as { title?: string; is_archived?: boolean };

    const { data, error } = await auth.supabase
      .from('conversations')
      .update(updates)
      .eq('id', id)
      .eq('user_id', auth.userId)
      .select('id, title, last_message_at, is_archived, created_at, updated_at')
      .single();

    if (error || !data) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found or cannot be updated.');
    }

    sendSuccess(res, { conversation: data });
  } catch (error) {
    next(error);
  }
}

export async function deleteConversation(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data, error } = await auth.supabase
      .from('conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', auth.userId)
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError(404, 'NOT_FOUND', 'Conversation not found.');
    }

    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
}

async function runStreamingTurn(
  req: Request,
  res: Response,
  options: { conversationId: string | null; userMessage: string; skipUserInsert?: boolean }
): Promise<void> {
  const auth = req.auth!;
  const startedAt = Date.now();

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let conversationId = options.conversationId;
  let conversationTitle = deriveTitle(options.userMessage);
  const isNewConversation = !conversationId;

  // Start RAG knowledge lookup (and existing history fetch) immediately in parallel with DB writes
  const knowledgePromise = env.isGeminiConfigured
    ? searchCollegeKnowledge(auth.supabase, options.userMessage, {
        includeUnverified: true,
        includeOutdated: false,
      }).catch(() => null)
    : Promise.resolve(null);

  const priorHistoryPromise = isNewConversation
    ? Promise.resolve({ data: [] as Array<{ role: string; content: string }> })
    : auth.supabase
        .from('messages')
        .select('role, content')
        .eq('conversation_id', conversationId)
        .eq('user_id', auth.userId)
        .order('created_at', { ascending: true })
        .limit(20);

  try {
    if (!conversationId) {
      const { data: created, error: convErr } = await auth.supabase
        .from('conversations')
        .insert({
          user_id: auth.userId,
          title: conversationTitle,
        })
        .select('id, title')
        .single();

      if (convErr || !created) {
        throw new AppError(500, 'CONVERSATION_CREATE_FAILED', convErr?.message ?? 'Failed to start chat.');
      }
      conversationId = created.id;
      conversationTitle = created.title;
    } else {
      const { data: existing, error: existingErr } = await auth.supabase
        .from('conversations')
        .select('id, title')
        .eq('id', conversationId)
        .eq('user_id', auth.userId)
        .single();

      if (existingErr || !existing) {
        throw new AppError(404, 'NOT_FOUND', 'Conversation not found.');
      }
      conversationTitle = existing.title;
    }

    let userMessageId: string | null = null;
    if (!options.skipUserInsert) {
      const { data: insertedUserMsg, error: msgErr } = await auth.supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          user_id: auth.userId,
          role: 'user',
          content: options.userMessage,
        })
        .select('id')
        .single();

      if (msgErr || !insertedUserMsg) {
        throw new AppError(500, 'MESSAGE_SAVE_FAILED', msgErr?.message ?? 'Failed to save message.');
      }
      userMessageId = insertedUserMsg.id;
    }

    writeSseEvent(res, 'session', {
      conversationId,
      userMessageId,
      title: conversationTitle,
    });

    if (!env.isGeminiConfigured) {
      writeSseEvent(res, 'error', {
        code: 'AI_NOT_CONFIGURED',
        message: 'GEMINI_API_KEY is not configured in backend/.env yet. Authentication and chat history are active, and AI responses will stream once GEMINI_API_KEY is provided.',
      });
      res.end();
      return;
    }

    writeSseEvent(res, 'status', {
      stage: 'retrieving_knowledge',
      detail: 'Searching KLE BCA Gokak documents & verified records...',
    });

    const [knowledgeResult, priorResult] = await Promise.all([
      knowledgePromise,
      priorHistoryPromise,
    ]);

    const { contextText, citations, noReliableAnswer, fallbackMessage } = knowledgeResult ?? {
      contextText: '',
      citations: [],
      noReliableAnswer: true,
      fallbackMessage: "I couldn't find verified information about this in the available college records. Please contact the college office for confirmation.",
    };

    const history: ChatTurnMessage[] = (priorResult.data ?? [])
      .filter((row) => row.role === 'user' || row.role === 'assistant')
      .slice(0, isNewConversation ? undefined : -1)
      .map((row) => ({ role: row.role as 'user' | 'assistant', content: row.content }));

    writeSseEvent(res, 'status', {
      stage: 'generating',
      detail: 'Generating CampusGenie response...',
    });

    let fullText = '';
    const toolCalls: unknown[] = [];
    let resolvedModel = env.GEMINI_CHAT_MODEL;

    const stream = streamCampusGenieReply({
      profile: auth.profile,
      supabase: auth.supabase,
      history,
      userMessage: options.userMessage,
      collegeContext: contextText,
      noReliableAnswer,
      fallbackMessage,
    });

    while (true) {
      const step = await stream.next();
      if (step.done) {
        if (step.value?.modelUsed) {
          resolvedModel = step.value.modelUsed;
        }
        break;
      }
      const evt = step.value;
      if (evt.type === 'status') {
        writeSseEvent(res, 'status', { stage: evt.stage, detail: evt.detail });
      } else if (evt.type === 'tool_call') {
        toolCalls.push(evt.summary);
        writeSseEvent(res, 'tool_call', evt.summary);
      } else if (evt.type === 'token') {
        fullText += evt.text;
        writeSseEvent(res, 'token', { text: evt.text });
      }
    }

    const followups = buildFollowUpPrompts(options.userMessage);
    writeSseEvent(res, 'citations', { citations });
    writeSseEvent(res, 'followups', { prompts: followups });

    const { data: assistantMsg } = await auth.supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        user_id: auth.userId,
        role: 'assistant',
        content: fullText,
        citations,
        tool_calls: toolCalls,
        suggested_prompts: followups,
        model_name: resolvedModel,
      })
      .select('id')
      .single();

    await auth.supabase
      .from('conversations')
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('user_id', auth.userId);

    await auth.supabase.from('ai_usage_logs').insert({
      user_id: auth.userId,
      feature: toolCalls.length > 0 ? 'function_calling' : 'chat',
      model_name: resolvedModel,
      latency_ms: Date.now() - startedAt,
      status: 'success',
    });

    writeSseEvent(res, 'done', {
      conversationId,
      assistantMessageId: assistantMsg?.id ?? null,
      model: resolvedModel,
    });
    res.end();
  } catch (error) {
    const appError =
      error instanceof AppError ? error : toFriendlyGeminiAppError(error);
    writeSseEvent(res, 'error', { code: appError.code, message: appError.message });
    res.end();
  }
}

export async function streamChat(req: Request, res: Response): Promise<void> {
  const { conversationId, message } = req.body as {
    conversationId?: string | null;
    message: string;
  };
  await runStreamingTurn(req, res, {
    conversationId: conversationId ?? null,
    userMessage: message.trim(),
  });
}

export async function regenerateLastResponse(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data: msgs, error } = await auth.supabase
      .from('messages')
      .select('id, role, content, created_at')
      .eq('conversation_id', id)
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(5);

    if (error || !msgs || msgs.length === 0) {
      throw new AppError(404, 'NOT_FOUND', 'No messages found to regenerate.');
    }

    const latestUser = msgs.find((m) => m.role === 'user');
    if (!latestUser) {
      throw new AppError(400, 'NO_USER_PROMPT', 'No user prompt found in this conversation.');
    }

    const latestMessage = msgs[0];
    if (latestMessage && latestMessage.role === 'assistant') {
      await auth.supabase
        .from('messages')
        .delete()
        .eq('id', latestMessage.id)
        .eq('user_id', auth.userId);
    }

    await runStreamingTurn(req, res, {
      conversationId: id,
      userMessage: latestUser.content,
      skipUserInsert: true,
    });
  } catch (error) {
    next(error);
  }
}
