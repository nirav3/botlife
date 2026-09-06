import { GoogleGenAI } from '@google/genai';
import { AppError } from '../middleware/error.middleware';

const client = process.env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : null;

// "-latest" alias, not a pinned version — Google periodically retires pinned
// model IDs for new API keys (e.g. gemini-2.5-flash 404s as of writing);
// the alias always points at Google's current recommended model in that tier.
//
// Flash-Lite over plain Flash: this endpoint's job (multi-turn slot-filling
// + drafting a schema-constrained JSON plan, low volume — rate-limited to
// 30 turns/user/15min in chat.routes.ts) doesn't need Flash's extra
// reasoning headroom, and Flash-Lite runs roughly 3-6x cheaper per token.
// If plan quality or on-topic/guardrail adherence (see the system prompt in
// chat.service.ts) noticeably degrades in practice, bump this back to
// 'gemini-flash-latest' — either here or via the GEMINI_MODEL env var,
// no code change needed either way.
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';

// Unlike email.ts (which silently no-ops without an API key, since a missed
// email is recoverable), chat has no fallback — an unconfigured key must
// surface as a real error to the caller.
export function getGeminiClient(): GoogleGenAI {
  if (!client) {
    throw new AppError(503, 'AI chat is not configured on this server');
  }
  return client;
}
