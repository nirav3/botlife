// ─── AI plan-chat conversation persistence ─────────────────────────────────
// ChatPlanPage's `messages` were plain useState — navigating away to review
// a drafted plan (Plan Builder) and then hitting Cancel unmounted the page
// and threw the whole conversation away. sessionStorage survives that
// navigation (and a refresh) while still clearing itself when the tab
// closes, so a user doesn't come back to a stale conversation days later.

const STORAGE_KEY = 'bodlife.chatPlanMessages';

export function loadStoredChatMessages<T>(): T[] | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

export function saveStoredChatMessages(messages: unknown[]): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
  } catch {
    // sessionStorage unavailable (private browsing quota, etc.) — the chat
    // just won't survive navigation; not worth surfacing an error for.
  }
}

export function clearStoredChatMessages(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
