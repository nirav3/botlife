// ─── Duration formatting for cardio sets ───────────────────────────────────
// Storage is always whole seconds (ExerciseSet.durationSecs / PlanSet.
// targetDurationSecs), same field already used for time-based strength
// holds (planks). No metric/imperial variant — unlike useUnits.ts, a
// duration reads the same in both unit systems — so this stays its own
// small file rather than folding into that hook (same rationale as
// perSetRamp.ts / progressionReason.ts being their own files).

/** Formats whole seconds as "M:SS" or "H:MM:SS" (e.g. 1705 → "28:25"). */
export function formatDuration(totalSecs: number): string {
  const secs = Math.max(0, Math.round(totalSecs));
  const hours = Math.floor(secs / 3600);
  const minutes = Math.floor((secs % 3600) / 60);
  const seconds = secs % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Parses a duration input string to whole seconds. Accepts "M:SS", "H:MM:SS",
 * or a bare number of minutes (e.g. "30" → 1800s) — the latter so a quick
 * "30" in a duration field does the obvious thing instead of requiring
 * "30:00". Returns null if the string is empty or unparseable.
 */
export function parseDurationInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => parseInt(p, 10));
    if (parts.some((p) => isNaN(p))) return null;
    let secs = 0;
    for (const part of parts) {
      secs = secs * 60 + part;
    }
    return secs > 0 ? secs : null;
  }

  const minutes = parseFloat(trimmed);
  if (isNaN(minutes) || minutes <= 0) return null;
  return Math.round(minutes * 60);
}
