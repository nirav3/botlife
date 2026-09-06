import { prisma } from '../lib/prisma';

// ─── Plan target attachment ─────────────────────────────────────────────────
// A WorkoutSession started from a plan (see startPlanDay in plans.controller.ts)
// only carries planId/dayNumber — the per-set targets (targetReps for a
// STRENGTH exercise, targetDurationSecs/targetDistanceMeters for a CARDIO
// one) live on the plan's PlanSet rows, not on the logged ExerciseSet, so
// they have to be re-attached by position (same exercise/set ordering) on
// every read, not just the initial start-day response. Shared here so
// GET /api/workouts/:sessionId shows the same "aim for ___" hints as the
// start-day response did, instead of losing them the moment the page
// re-fetches.
//
// Position-based matching assumes the plan day's exercises/sets haven't
// been added to or reordered since the session started (true for the
// exercises copied in at start-day time; a user-added ad-hoc exercise just
// falls past the end of planDay.exercises and gets no target, which is
// correct — it was never part of the plan).

export async function getPlanDayForSession(planId: string | null, dayNumber: number | null) {
  if (!planId || dayNumber == null) return null;
  return prisma.planDay.findFirst({
    where: { planId, dayNumber },
    include: {
      exercises: {
        orderBy: { orderIndex: 'asc' },
        include: { sets: { orderBy: [{ isWarmup: 'desc' as const }, { setNumber: 'asc' as const }] } },
      },
    },
  });
}

type PlanDayWithSets = NonNullable<Awaited<ReturnType<typeof getPlanDayForSession>>>;

interface SessionLike {
  exerciseLogs: { sets: Record<string, unknown>[] }[];
}

/** Returns `session` unchanged if it wasn't started from a plan (planDay null). */
export function attachSetTargets<T extends SessionLike>(session: T, planDay: PlanDayWithSets | null): T {
  if (!planDay) return session;

  return {
    ...session,
    exerciseLogs: session.exerciseLogs.map((log, exIndex) => {
      const planEx = planDay.exercises[exIndex];
      if (!planEx) return log; // ad-hoc exercise added after start-day — not part of the plan
      return {
        ...log,
        sets: log.sets.map((set, setIndex) => ({
          ...set,
          targetReps: planEx.sets[setIndex]?.targetReps ?? null,
          targetDurationSecs: planEx.sets[setIndex]?.targetDurationSecs ?? null,
          targetDistanceMeters: planEx.sets[setIndex]?.targetDistanceMeters ?? null,
        })),
      };
    }),
  };
}
