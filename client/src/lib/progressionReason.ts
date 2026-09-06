import type {
  ProgressionReasonKey,
  ProgressionReasonParams,
  CardioProgressionReasonKey,
  CardioProgressionReasonParams,
  AnyProgressionSuggestion,
  CardioProgressionSuggestion,
} from '@/types';
import type { useUnits } from '@/hooks/useUnits';
import { formatDuration } from '@/lib/duration';

/**
 * progressionType's value set is disjoint between the two suggestion shapes
 * ('weight'|'reps' vs 'distance'|'pace') — see AnyProgressionSuggestion's
 * doc comment in types/index.ts.
 */
export function isCardioProgressionSuggestion(
  s: AnyProgressionSuggestion
): s is CardioProgressionSuggestion {
  return s.progressionType === 'distance' || s.progressionType === 'pace';
}

/**
 * Builds the human-readable progression explanation in the user's chosen
 * unit (kg or lb) from the API's structured `reasonKey` + `reasonParams`.
 *
 * The API's own `reason` field is always kg-denominated English text — it's
 * there for API consumers that don't do unit conversion (Swagger's "try it
 * out", a non-JS client), not for this UI. Every weight-bearing surface in
 * this app should call this instead of displaying `reason` directly or
 * regex-parsing "kg" out of it — that broke silently for imperial users
 * whenever the sentence wording changed.
 */
export function formatProgressionReason(
  key: ProgressionReasonKey,
  params: ProgressionReasonParams,
  units: ReturnType<typeof useUnits>
): string {
  const decimals = units.isImperial ? 0 : 1;
  const weight = (kg: number) => units.formatWeight(kg, { decimals });
  const increment = (kg: number) => {
    const displayDelta = units.kgToDisplay(kg);
    return `${displayDelta.toFixed(decimals)} ${units.weightUnit}`;
  };

  const p = params;

  switch (key) {
    case 'weight_ready':
      return `You've hit ${p.consecutiveSessions} sessions at ${weight(p.currentWeightKg)} averaging ${p.currentReps} reps. Time to increase by ${increment(p.incrementKg ?? 0)}!`;
    case 'weight_hold':
      return `Great reps! Stay at ${weight(p.currentWeightKg)} for ${p.sessionsNeeded} more session(s) to confirm readiness, then increase by ${increment(p.incrementKg ?? 0)}.`;
    case 'weight_working':
      return `Aim for ${p.repsThreshold}+ avg reps at ${weight(p.currentWeightKg)} before increasing. Currently averaging ${p.currentReps} reps.`;
    case 'reps_ready':
      return `You've hit ${p.consecutiveSessions} sessions at ${weight(p.currentWeightKg)} averaging ${p.currentReps} reps. Time to add ${increment(p.incrementKg ?? 0)}.`;
    case 'reps_ready_bodyweight':
      return `You've hit ${p.consecutiveSessions} sessions at bodyweight averaging ${p.currentReps} reps. Time to add a bit of extra load (weighted vest/belt) if you can.`;
    case 'reps_hold':
      return `Great reps! Stay at ${weight(p.currentWeightKg)} for ${p.sessionsNeeded} more session(s) to confirm readiness, then we'll add load.`;
    case 'reps_working':
      return `Weight stays at ${weight(p.currentWeightKg)} — aim for ${p.nextRepTarget} reps next session (currently averaging ${p.currentReps}).`;
  }
}

/**
 * Cardio analog of formatProgressionReason — same rationale (the API's own
 * `reason` field is km-denominated plain English; a UI that respects the
 * user's km/mi preference should build its own copy from reasonKey/reasonParams).
 */
export function formatCardioProgressionReason(
  key: CardioProgressionReasonKey,
  params: CardioProgressionReasonParams,
  units: ReturnType<typeof useUnits>
): string {
  const dist = (m: number) => units.formatDistance(m);
  const p = params;

  switch (key) {
    case 'distance_ready':
      return `You've held your pace at ${dist(p.currentDistanceMeters)} for ${p.consecutiveSessions} sessions. Time to try ${dist(p.currentDistanceMeters + (p.incrementMeters ?? 0))}!`;
    case 'distance_hold':
      return `Good pace! Keep going ${dist(p.currentDistanceMeters)} for ${p.sessionsNeeded} more session(s) to confirm you're ready to go further.`;
    case 'distance_working':
      return `Focus on holding your pace at ${dist(p.currentDistanceMeters)} before going further.`;
    case 'pace_ready':
      return `You've covered ${dist(p.currentDistanceMeters)} consistently for ${p.consecutiveSessions} sessions. Try to finish in ${formatDuration(p.currentDurationSecs - (p.incrementSecs ?? 0))} next time!`;
    case 'pace_hold':
      return `Keep covering ${dist(p.currentDistanceMeters)} for ${p.sessionsNeeded} more session(s) so we can suggest a faster target time.`;
    case 'pace_working':
      return `Log a few more sessions at a consistent distance so we can track your pace.`;
  }
}
