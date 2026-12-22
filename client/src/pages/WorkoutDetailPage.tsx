import { useState, useRef, useEffect, useMemo, FormEvent, KeyboardEvent } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import axios from 'axios';
import { Pencil, Rocket, Shuffle, Lightbulb, X } from 'lucide-react';
import { workoutsApi } from '@/api/workouts';
import { progressionApi } from '@/api/progression';
import { weightApi } from '@/api/weight';
import { exercisesApi } from '@/api/exercises';
import { useUnits } from '@/hooks/useUnits';
import { useAuth } from '@/hooks/useAuth';
import { getDefaultStartingWeightKg, isBodyweightExercise, isDumbbellExercise, isCardioExercise } from '@/lib/defaultWeight';
import { rampFallbackWeightsKg } from '@/lib/perSetRamp';
import { buildExerciseCatalogIndex, lookupExerciseCatalog } from '@/lib/exerciseCatalog';
import { formatDuration, parseDurationInput } from '@/lib/duration';
import { isCardioProgressionSuggestion } from '@/lib/progressionReason';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { ExerciseMedia } from '@/components/ExerciseMedia';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import type { ExerciseLog, ExerciseSetWithTarget, ProgressionSuggestion, CardioProgressionSuggestion, ExerciseCatalogEntry, ExerciseType } from '@/types';
import toast from 'react-hot-toast';

function extractErrorMessage(err: unknown, fallback: string): string {
  return axios.isAxiosError(err)
    ? (err.response?.data as { error?: string })?.error ?? fallback
    : fallback;
}

// ─── Inline editable cell ─────────────────────────────────────────────────────
// Renders as plain text; clicking it swaps to an <input> that saves on blur/Enter.

interface EditableCellProps {
  value: string;
  placeholder: string;
  inputType?: 'number' | 'text';
  step?: string;
  onSave: (raw: string) => void;
  className?: string;
}

function EditableCell({ value, placeholder, inputType = 'number', step = 'any', onSave, className = '' }: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync draft when value changes externally (after save)
  useEffect(() => { if (!editing) setDraft(value); }, [value, editing]);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onSave(draft);
  };

  const handleKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { setDraft(value); setEditing(false); }
  };

  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);

  if (editing) {
    return (
      <input
        ref={inputRef}
        type={inputType}
        step={step}
        min="0"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={handleKey}
        className={`w-full rounded border border-accent-violet bg-surface text-ink px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-accent-violet/40 ${className}`}
      />
    );
  }

  return (
    <button
      onClick={() => { setDraft(value); setEditing(true); }}
      title="Click to edit"
      className={`w-full text-left rounded px-2 py-1 text-sm transition-colors hover:bg-surface-2 hover:text-accent-violet group ${
        value ? 'text-ink font-medium' : 'text-muted italic'
      } ${className}`}
    >
      {value || placeholder}
      <Pencil className="inline w-3 h-3 ml-1 opacity-0 group-hover:opacity-60 text-accent-violet" />
    </button>
  );
}

// ─── Progression badge for an exercise ───────────────────────────────────────
function ProgressionBadge({
  suggestion,
  estimatedWeightKg,
  isBodyweight,
  isBeginnerPlan,
  units,
}: {
  suggestion: ProgressionSuggestion | undefined;
  /** No logged history yet — a rough bodyweight/age/sex-based starting-point guess. */
  estimatedWeightKg?: number | null;
  /** True bodyweight movement (pull-ups, dips...) — no added-weight estimate applies. */
  isBodyweight?: boolean;
  /** Session started from a Beginner-difficulty plan — the estimate above was already notched down for it. */
  isBeginnerPlan?: boolean;
  units: ReturnType<typeof useUnits>;
}) {
  const decimals = units.isImperial ? 0 : 1;

  if (!suggestion) {
    if (estimatedWeightKg == null) return null;
    if (isBodyweight && estimatedWeightKg === 0) {
      return (
        <span
          className="inline-flex items-center gap-1 text-xs bg-surface-2 text-muted border border-line px-2 py-0.5 rounded-full"
          title="Bodyweight exercise — start with just your bodyweight, add extra load once it feels easy"
        >
          Estimated start: bodyweight only
        </span>
      );
    }
    const estimated = units.kgToDisplay(units.roundSuggestedWeightKg(estimatedWeightKg));
    return (
      <span
        className="inline-flex items-center gap-1 text-xs bg-surface-2 text-muted border border-line px-2 py-0.5 rounded-full"
        title={
          isBeginnerPlan
            ? 'No logged history for this exercise yet — a rough starting point based on your profile, kept light since this is a Beginner plan'
            : 'No logged history for this exercise yet — a rough starting point based on your profile'
        }
      >
        Estimated start: ~{estimated.toFixed(decimals)} {units.weightUnit}
        {isBeginnerPlan && <span className="ml-1 normal-case text-[10px]">(kept light)</span>}
      </span>
    );
  }

  const suggested = units.kgToDisplay(units.roundSuggestedWeightKg(suggestion.suggestedWeightKg));

  // Sets ramp weight-up for 'weight' exercises, or hold weight flat and vary
  // reps for 'reps' exercises — flagged so the per-set numbers below don't
  // look inconsistent at a glance.
  const styleHint = (
    <span
      className="text-[10px] text-muted normal-case"
      title={
        suggestion.progressionType === 'weight'
          ? 'Working sets ramp up in weight toward this target; reps stay the same each set'
          : 'Weight stays the same across sets; the rep target is what climbs over time'
      }
    >
      {suggestion.progressionType === 'weight' ? 'ramping sets' : 'reps focus'}
    </span>
  );

  if (suggestion.readyForProgression) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs bg-surface-2 text-accent-violet border border-line px-2 py-0.5 rounded-full font-medium">
        <Rocket className="w-3 h-3" /> Try {suggested.toFixed(decimals)} {units.weightUnit} today {styleHint}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs bg-surface-2 text-muted border border-line px-2 py-0.5 rounded-full">
      Last: {units.formatWeight(suggestion.currentWeightKg)} × {suggestion.currentReps} reps {styleHint}
    </span>
  );
}

// ─── Cardio progression badge for an exercise ─────────────────────────────────
function CardioProgressionBadge({
  suggestion,
  units,
}: {
  suggestion: CardioProgressionSuggestion | undefined;
  units: ReturnType<typeof useUnits>;
}) {
  if (!suggestion) return null;

  const styleHint = (
    <span
      className="text-[10px] text-muted normal-case"
      title={
        suggestion.progressionType === 'distance'
          ? "You've held pace — aim to go a bit further next time"
          : "Distance is holding steady — aim to finish a bit faster"
      }
    >
      {suggestion.progressionType === 'distance' ? 'distance focus' : 'pace focus'}
    </span>
  );

  if (suggestion.readyForProgression) {
    const target = suggestion.progressionType === 'distance'
      ? units.formatDistance(suggestion.suggestedDistanceMeters)
      : formatDuration(suggestion.suggestedDurationSecs ?? suggestion.currentDurationSecs);
    return (
      <span className="inline-flex items-center gap-1.5 text-xs bg-surface-2 text-accent-violet border border-line px-2 py-0.5 rounded-full font-medium">
        <Rocket className="w-3 h-3" /> Try {target} today {styleHint}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs bg-surface-2 text-muted border border-line px-2 py-0.5 rounded-full">
      Last: {units.formatDistance(suggestion.currentDistanceMeters)} in {formatDuration(suggestion.currentDurationSecs)} {styleHint}
    </span>
  );
}

// ─── Exercise card with inline-editable sets ──────────────────────────────────
function ExerciseCard({
  log,
  sessionId,
  units,
  planDifficulty,
}: {
  log: ExerciseLog;
  sessionId: string;
  units: ReturnType<typeof useUnits>;
  /** This session's plan.difficulty, if started from a plan — notches down the no-history weight estimate for Beginner plans. */
  planDifficulty?: string | null;
}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const isCardio = log.exerciseType === 'CARDIO';
  const [addSetModal, setAddSetModal] = useState(false);
  const [setWeightDisplay, setSetWeightDisplay] = useState('');
  const [setReps, setSetReps] = useState('');
  const [setRpe, setSetRpe] = useState('');
  const [isWarmup, setIsWarmup] = useState(false);

  // Cardio is a single "how far / how long" entry per exercise, not a table
  // of sets — no set numbers, no +Set, no weight/reps/RPE. Draft state for
  // the two always-visible inputs, synced from the (at most one) underlying
  // ExerciseSet and saved on blur; see the isCardio branch below.
  const cardioSet = log.sets[0] as ExerciseSetWithTarget | undefined;
  const [distanceDraft, setDistanceDraft] = useState('');
  const [durationDraft, setDurationDraft] = useState('');
  useEffect(() => {
    setDistanceDraft(cardioSet?.distanceMeters != null ? String(units.metersToDisplay(cardioSet.distanceMeters)) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardioSet?.distanceMeters]);
  useEffect(() => {
    setDurationDraft(cardioSet?.durationSecs != null ? formatDuration(cardioSet.durationSecs) : '');
  }, [cardioSet?.durationSecs]);

  // Lazily fetch progression suggestion for this exercise — the response
  // shape depends on the exercise's own type (weight/reps vs distance/pace),
  // so split into the two narrowed variants each branch below actually uses.
  const { data: anySuggestion } = useQuery({
    queryKey: ['progression-exercise', log.exerciseName],
    queryFn: () => progressionApi.forExercise(log.exerciseName),
    // Don't error-toast on 404 (no history yet)
    retry: false,
    throwOnError: false,
  });
  const cardioSuggestion = anySuggestion && isCardioProgressionSuggestion(anySuggestion) ? anySuggestion : undefined;
  const suggestion = anySuggestion && !isCardioProgressionSuggestion(anySuggestion) ? anySuggestion : undefined;

  // Only needed as an input to the no-history fallback estimate below —
  // cheap to fetch, and React Query dedupes this against the same call
  // already made elsewhere (Dashboard, Weight page) in the same session.
  const { data: weightStats } = useQuery({ queryKey: ['weight-stats'], queryFn: weightApi.stats });

  // The catalog is small and effectively static — every ExerciseCard on the
  // page shares this one fetch (React Query dedupes identical queryKeys),
  // and a long staleTime means it's essentially free after the first load.
  const { data: catalog } = useQuery({
    queryKey: ['exercise-catalog'],
    queryFn: exercisesApi.catalog,
    staleTime: 30 * 60 * 1000,
  });
  const catalogIndex = useMemo(() => (catalog ? buildExerciseCatalogIndex(catalog) : undefined), [catalog]);
  const catalogEntry: ExerciseCatalogEntry | null = lookupExerciseCatalog(catalogIndex, log.exerciseName);

  const updateSetMutation = useMutation({
    mutationFn: ({ setId, data }: { setId: string; data: { weightKg?: number; reps?: number; durationSecs?: number; distanceMeters?: number } }) =>
      workoutsApi.updateSet(sessionId, log.id, setId, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workout', sessionId] }),
    onError: () => toast.error('Failed to save'),
  });

  const deleteSetMutation = useMutation({
    mutationFn: (setId: string) => workoutsApi.deleteSet(sessionId, log.id, setId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workout', sessionId] }),
    onError: () => toast.error('Failed to delete set'),
  });

  const swapMutation = useMutation({
    mutationFn: () => workoutsApi.swapExercise(sessionId, log.id),
    onSuccess: (updated) => {
      qc.invalidateQueries({ queryKey: ['workout', sessionId] });
      toast.success(`Swapped to ${updated.exerciseName}`);
    },
    onError: (err) => toast.error(extractErrorMessage(err, 'Could not swap exercise')),
  });

  const addSetMutation = useMutation({
    mutationFn: () => {
      const nextSetNumber = (log.sets[log.sets.length - 1]?.setNumber ?? 0) + 1;
      const weightKg = units.parseWeightInput(setWeightDisplay) ?? undefined;
      return workoutsApi.addSet(sessionId, log.id, {
        setNumber: nextSetNumber,
        weightKg,
        reps: setReps ? parseInt(setReps) : undefined,
        rpe: setRpe ? parseFloat(setRpe) : undefined,
        isWarmup,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout', sessionId] });
      toast.success('Set added');
      setAddSetModal(false);
      setSetWeightDisplay(''); setSetReps(''); setSetRpe(''); setIsWarmup(false);
    },
    onError: () => toast.error('Failed to add set'),
  });

  // Save weight cell — raw is in display unit
  const handleWeightSave = (setId: string, raw: string) => {
    const weightKg = units.parseWeightInput(raw);
    if (weightKg === null) return;
    updateSetMutation.mutate({ setId, data: { weightKg } });
  };

  // Save reps cell
  const handleRepsSave = (setId: string, raw: string) => {
    const reps = parseInt(raw);
    if (isNaN(reps) || reps < 0) return;
    updateSetMutation.mutate({ setId, data: { reps } });
  };

  // Cardio's single entry — creates the one ExerciseSet on first save,
  // updates it after that. Distance/duration save independently of each
  // other (blurring one field shouldn't require the other to be filled).
  const saveCardioMutation = useMutation({
    mutationFn: (data: { durationSecs?: number; distanceMeters?: number }) =>
      cardioSet
        ? workoutsApi.updateSet(sessionId, log.id, cardioSet.id, data)
        : workoutsApi.addSet(sessionId, log.id, { setNumber: 1, ...data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['workout', sessionId] }),
    onError: () => toast.error('Failed to save'),
  });

  const handleDurationSave = (raw: string) => {
    const durationSecs = parseDurationInput(raw);
    if (durationSecs === null) return;
    saveCardioMutation.mutate({ durationSecs });
  };

  const handleDistanceSave = (raw: string) => {
    const distanceMeters = units.parseDistanceInput(raw);
    if (distanceMeters === null) return;
    saveCardioMutation.mutate({ distanceMeters });
  };

  const setsWithTargets = log.sets as ExerciseSetWithTarget[];
  const hasStarted = log.sets.some((s) => s.weightKg != null || s.reps != null || s.durationSecs != null || s.distanceMeters != null);

  // Cardio is intentionally NOT the strength table (no sets, no weight/reps,
  // no RPE, no progression badge — none of that has a meaningful cardio
  // equivalent here). Just how far and how long, as one entry per exercise.
  if (isCardio) {
    const target = cardioSet && (cardioSet.targetDurationSecs || cardioSet.targetDistanceMeters)
      ? [
          cardioSet.targetDurationSecs ? formatDuration(cardioSet.targetDurationSecs) : null,
          cardioSet.targetDistanceMeters ? units.formatDistance(cardioSet.targetDistanceMeters) : null,
        ].filter(Boolean).join(' · ')
      : null;

    // Placeholder fallback chain: plan target first, then the progression
    // engine's suggestion (last time's distance/duration, or the bumped-up
    // target once ready), then a generic hint.
    const suggestedDistanceMeters = cardioSuggestion?.readyForProgression
      ? cardioSuggestion.suggestedDistanceMeters
      : cardioSuggestion?.currentDistanceMeters;
    const suggestedDurationSecs = cardioSuggestion?.readyForProgression
      ? cardioSuggestion.suggestedDurationSecs ?? cardioSuggestion.currentDurationSecs
      : cardioSuggestion?.currentDurationSecs;

    return (
      <Card>
        <ExerciseMedia exerciseName={log.exerciseName} variant="banner" />
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-semibold text-ink">{log.exerciseName}</h2>
              <span className="inline-flex items-center gap-1 text-xs bg-surface-2 text-muted border border-line px-2 py-0.5 rounded-full">
                🏃 Cardio
              </span>
              <CardioProgressionBadge suggestion={cardioSuggestion} units={units} />
            </div>
            {!hasStarted && (
              <Button
                size="sm"
                variant="ghost"
                loading={swapMutation.isPending}
                onClick={() => swapMutation.mutate()}
                title="Swap for a random alternative in the same category"
              >
                <Shuffle className="w-3.5 h-3.5" /> Swap
              </Button>
            )}
          </div>
          {log.notes && <p className="mt-2 text-xs text-muted italic">{log.notes}</p>}
        </CardHeader>

        <CardBody className="space-y-3">
          {target && <p className="text-xs text-accent-violet font-medium">Plan target: {target}</p>}
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={`Distance (${units.distanceUnit})`}
              type="number"
              step="0.01"
              min="0"
              value={distanceDraft}
              onChange={(e) => setDistanceDraft(e.target.value)}
              onBlur={() => handleDistanceSave(distanceDraft)}
              placeholder={
                cardioSet?.targetDistanceMeters
                  ? String(units.metersToDisplay(cardioSet.targetDistanceMeters))
                  : suggestedDistanceMeters
                    ? String(units.metersToDisplay(suggestedDistanceMeters))
                    : '5'
              }
            />
            <Input
              label="Time"
              value={durationDraft}
              onChange={(e) => setDurationDraft(e.target.value)}
              onBlur={() => handleDurationSave(durationDraft)}
              placeholder={
                cardioSet?.targetDurationSecs
                  ? formatDuration(cardioSet.targetDurationSecs)
                  : suggestedDurationSecs
                    ? formatDuration(suggestedDurationSecs)
                    : '30:00'
              }
            />
          </div>
        </CardBody>
      </Card>
    );
  }

  const hasTargets = setsWithTargets.some((s) => s.targetReps);
  const isBodyweight = isBodyweightExercise(log.exerciseName, catalogEntry);
  // Dumbbell weight is conventionally per dumbbell ("curling 20s" = 20 in
  // each hand), not a combined total — flagged here so the UI can label it
  // regardless of whether the number shown is our estimate or the real
  // progression suggestion built from what the user already logged. Catalog
  // match (when there is one) also correctly excludes e.g. swings/goblet
  // squats, which use one dumbbell held two-handed, not one per side.
  const isDumbbell = isDumbbellExercise(log.exerciseName, catalogEntry);

  // Suggested weight display value (for the column header hint) — rounded
  // to the nearest 5lb-equivalent so it's a practical number to load up.
  const suggestedDisplay = suggestion?.readyForProgression
    ? units.kgToDisplay(units.roundSuggestedWeightKg(suggestion.suggestedWeightKg)).toFixed(units.isImperial ? 0 : 1)
    : null;

  // Progression-engine-driven placeholders for empty (working) sets — the
  // weight/reps to aim for today, instead of a generic static number.
  // Ready to progress → the bumped-up weight; otherwise → last time's weight.
  const progressionWeightKg = suggestion?.readyForProgression
    ? suggestion.suggestedWeightKg
    : suggestion?.currentWeightKg ?? null;

  // No logged history for this exact exercise yet (first time, or right
  // after a swap) — fall back to a rough bodyweight/age/sex-based estimate
  // rather than one flat generic number for every exercise. Still falls
  // through to the old generic placeholder below if we don't have enough
  // profile info to make even that estimate. Notched further down for a
  // Beginner-difficulty plan — starting too heavy is what discourages a
  // first-timer, not starting a bit light.
  const fallbackWeightKg = progressionWeightKg == null
    ? getDefaultStartingWeightKg({
        dateOfBirth: user?.dateOfBirth,
        sex: user?.sex,
        muscleGroup: log.muscleGroup,
        exerciseName: log.exerciseName,
        bodyweightKg: weightStats?.current,
        planDifficulty,
        catalogEntry,
      })
    : null;

  const suggestedWeightKg = progressionWeightKg ?? fallbackWeightKg;
  // Bodyweight fallback (0 = no added load suggested yet) reads as "BW", not "0 kg".
  const suggestedWeightPlaceholder = suggestedWeightKg != null
    ? (isBodyweight && suggestedWeightKg === 0 && progressionWeightKg == null
        ? 'BW'
        : units.kgToDisplay(units.roundSuggestedWeightKg(suggestedWeightKg)).toFixed(units.isImperial ? 0 : 1))
    : null;
  const suggestedRepsPlaceholder = suggestion?.readyForProgression
    ? suggestion.suggestedReps
    : suggestion?.currentReps ?? null;

  // Warmup placeholder — 60% of the first working set's weight (its logged
  // weight if the user has already entered one today, otherwise the same
  // suggestion used for the working sets above).
  const firstWorkingSet = [...log.sets].sort((a, b) => a.setNumber - b.setNumber).find((s) => !s.isWarmup);
  const warmupReferenceWeightKg = firstWorkingSet?.weightKg ?? suggestedWeightKg;
  const warmupWeightPlaceholder = warmupReferenceWeightKg != null
    ? (isBodyweight && warmupReferenceWeightKg === 0 && progressionWeightKg == null
        ? 'BW'
        : units.kgToDisplay(units.roundSuggestedWeightKg(warmupReferenceWeightKg * 0.6)).toFixed(units.isImperial ? 0 : 1))
    : null;

  // No real progression suggestion yet (brand-new exercise) — still ramp the
  // rough starting-point estimate up across working sets rather than
  // repeating one flat number on every row, same as exercises with history.
  // Skipped for a true zero-load bodyweight estimate (ramping 0 is a no-op —
  // every row already reads "BW").
  const fallbackWorkingSetCount = setsWithTargets.filter((s) => !s.isWarmup).length;
  const fallbackRampKg = progressionWeightKg == null && suggestedWeightKg != null && !(isBodyweight && suggestedWeightKg === 0)
    ? rampFallbackWeightsKg(suggestedWeightKg, fallbackWorkingSetCount)
    : null;
  // Reps target for that same no-history case — held constant across sets
  // while the weight above ramps, matching the 'weight'-type convention the
  // progression engine uses once real history exists (see targetRepsPerSet
  // in src/services/progression.service.ts). Without this, a brand-new
  // exercise showed a numeric weight ramp but a bare "reps" placeholder,
  // which read as broken/inconsistent.
  const FALLBACK_REPS_TARGET = 8;
  const fallbackRepsTarget = fallbackRampKg ? FALLBACK_REPS_TARGET : null;

  // Running counter of working (non-warmup) sets seen so far while rendering
  // the table below — used to pull each set's own entry out of
  // perSetSuggestions/fallbackRampKg instead of repeating one flat number
  // on every row.
  let workingSetIndex = 0;

  return (
    <Card>
      <ExerciseMedia exerciseName={log.exerciseName} variant="banner" />
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-semibold text-ink">{log.exerciseName}</h2>
            {log.muscleGroup && <p className="text-xs text-muted">{log.muscleGroup}</p>}
            {isDumbbell && (
              <span
                className="inline-flex items-center gap-1 text-xs bg-surface-2 text-muted border border-line px-2 py-0.5 rounded-full"
                title="Every weight shown or logged for this exercise is per dumbbell — the number you'd hold in each hand, not the combined total"
              >
                ⚖️ Weight is per dumbbell
              </span>
            )}
            <ProgressionBadge suggestion={suggestion} estimatedWeightKg={fallbackWeightKg} isBodyweight={isBodyweight} isBeginnerPlan={planDifficulty?.toLowerCase() === 'beginner'} units={units} />
          </div>
          <div className="flex gap-2 shrink-0">
            {!hasStarted && (
              <Button
                size="sm"
                variant="ghost"
                loading={swapMutation.isPending}
                onClick={() => swapMutation.mutate()}
                title="Swap for a random alternative in the same muscle group"
              >
                <Shuffle className="w-3.5 h-3.5" /> Swap
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setAddSetModal(true)}>
              + Set
            </Button>
          </div>
        </div>
        {log.notes && (
          <p className="mt-2 text-xs text-muted italic">{log.notes}</p>
        )}
      </CardHeader>

      <CardBody className="p-0">
        {/* Horizontally scrollable on narrow screens instead of squeezing
            columns down to illegible widths */}
        <div className="overflow-x-auto">
        <div className={hasTargets ? 'min-w-[560px]' : 'min-w-[480px]'}>
        {/* Table header */}
        <div className={`grid text-xs text-muted uppercase tracking-wide px-3 py-1.5 bg-surface-2 border-b border-line ${hasTargets ? 'grid-cols-6' : 'grid-cols-5'}`}>
          <span className="pl-2">Set</span>
          <span>
            Weight ({units.weightUnit})
            {suggestedDisplay && (
              <span className="ml-1 normal-case text-accent-violet font-normal not-italic">
                · suggested {suggestedDisplay}
              </span>
            )}
          </span>
          <span>Reps</span>
          {hasTargets && <span className="text-accent-violet normal-case font-normal">Plan target</span>}
          <span>RPE</span>
          <span></span>
        </div>

        {setsWithTargets.length === 0 && (
          <p className="text-xs text-muted px-6 py-4">No sets yet — click + Set to add one</p>
        )}

        {setsWithTargets.map((set) => {
          // Current weight in display unit for the editable cell
          const weightDisplay = set.weightKg != null
            ? units.kgToDisplay(set.weightKg).toFixed(units.isImperial ? 0 : 1)
            : '';

          const repsDisplay = set.reps != null ? String(set.reps) : '';

          // This set's own entry from the progression engine's per-set ramp
          // (weight-type exercises ramp weight up across sets; reps-type
          // exercises hold weight flat and taper the rep target instead).
          // Extra sets beyond the suggested count reuse the last entry.
          if (!set.isWarmup) workingSetIndex += 1;
          const perSetSuggestion = !set.isWarmup && suggestion?.perSetSuggestions.length
            ? suggestion.perSetSuggestions[
                Math.min(workingSetIndex, suggestion.perSetSuggestions.length) - 1
              ]
            : null;

          // This set's own entry from the fallback ramp — same idea as
          // perSetSuggestion above, for a brand-new exercise with no real
          // progression suggestion yet.
          const fallbackRampWeightKg = !set.isWarmup && fallbackRampKg?.length
            ? fallbackRampKg[Math.min(workingSetIndex, fallbackRampKg.length) - 1]
            : null;

          // Working sets get the progression-engine's per-set suggestion as
          // their placeholder (or the ramped fallback estimate if there's no
          // real suggestion yet); warmups get 60% of the first working set's weight.
          const weightPlaceholder = set.isWarmup
            ? warmupWeightPlaceholder ?? units.weightPlaceholder
            : perSetSuggestion
              ? (isBodyweight && perSetSuggestion.weightKg === 0
                  ? 'BW'
                  : units.kgToDisplay(units.roundSuggestedWeightKg(perSetSuggestion.weightKg)).toFixed(units.isImperial ? 0 : 1))
              : fallbackRampWeightKg != null
                ? units.kgToDisplay(units.roundSuggestedWeightKg(fallbackRampWeightKg)).toFixed(units.isImperial ? 0 : 1)
                : suggestedWeightPlaceholder ?? units.weightPlaceholder;
          const repsPlaceholder = set.isWarmup
            ? 'reps'
            : perSetSuggestion
              ? String(perSetSuggestion.reps)
              : suggestedRepsPlaceholder != null
                ? String(suggestedRepsPlaceholder)
                : fallbackRepsTarget != null
                  ? String(fallbackRepsTarget)
                  : 'reps';

          return (
            <div
              key={set.id}
              className={`grid items-center px-3 py-1 border-b last:border-b-0 border-line ${set.isWarmup ? 'bg-accent-coral/10' : ''} ${hasTargets ? 'grid-cols-6' : 'grid-cols-5'}`}
            >
              {/* Set number */}
              <span className="pl-2 text-sm text-muted font-medium">
                {set.isWarmup ? 'W' : set.setNumber}
              </span>

              {/* Editable weight */}
              <EditableCell
                value={weightDisplay}
                placeholder={weightPlaceholder === 'BW' ? 'BW' : `${weightPlaceholder} ${units.weightUnit}`}
                step={units.weightInputStep}
                onSave={(raw) => handleWeightSave(set.id, raw)}
              />

              {/* Editable reps */}
              <EditableCell
                value={repsDisplay}
                placeholder={repsPlaceholder}
                step="1"
                onSave={(raw) => handleRepsSave(set.id, raw)}
              />

              {/* Plan target reps (read-only hint) */}
              {hasTargets && (
                <span className="text-xs text-accent-violet font-medium px-2">
                  {set.targetReps ?? '—'}
                </span>
              )}

              {/* RPE (read-only for now) */}
              <span className="text-sm text-muted px-2">
                {set.rpe != null ? set.rpe : '—'}
              </span>

              {/* Delete */}
              <button
                onClick={() => deleteSetMutation.mutate(set.id)}
                className="text-danger/50 hover:text-danger transition-colors justify-self-end pr-2"
                aria-label="Delete set"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
        </div>
        </div>
      </CardBody>

      {/* Add set modal */}
      <Modal open={addSetModal} onClose={() => setAddSetModal(false)} title={`Add set — ${log.exerciseName}`}>
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); addSetMutation.mutate(); }} className="space-y-4">
          {/* Show suggestion as a prompt */}
          {suggestion?.readyForProgression && (
            <div className="bg-surface-2 border border-line rounded-lg px-4 py-3 text-sm text-accent-violet flex items-start gap-2">
              <Rocket className="w-4 h-4 shrink-0 mt-0.5" />
              <span><strong>Suggested:</strong> {units.formatWeight(units.roundSuggestedWeightKg(suggestion.suggestedWeightKg))} — you've earned this increase!</span>
            </div>
          )}
          {suggestion && !suggestion.readyForProgression && suggestion.currentWeightKg > 0 && (
            <div className="bg-surface-2 border border-line rounded-lg px-4 py-3 text-sm text-muted">
              Last time: {units.formatWeight(suggestion.currentWeightKg)} × {suggestion.currentReps} reps avg
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Input
              label={`Weight (${units.weightUnit})`}
              type="number"
              step={units.weightInputStep}
              min="0"
              value={setWeightDisplay}
              onChange={(e) => setSetWeightDisplay(e.target.value)}
              placeholder={
                (isWarmup ? warmupWeightPlaceholder : suggestedWeightPlaceholder) ?? units.weightPlaceholder
              }
              autoFocus
            />
            <Input
              label="Reps"
              type="number"
              value={setReps}
              onChange={(e) => setSetReps(e.target.value)}
              placeholder={suggestedRepsPlaceholder != null ? String(suggestedRepsPlaceholder) : '10'}
            />
          </div>
          <Input
            label="RPE (1–10, optional)"
            type="number"
            step="0.5"
            min="1"
            max="10"
            value={setRpe}
            onChange={(e) => setSetRpe(e.target.value)}
            placeholder="8"
          />
          <label className="flex items-center gap-2 text-sm text-ink cursor-pointer">
            <input type="checkbox" checked={isWarmup} onChange={(e) => setIsWarmup(e.target.checked)} className="rounded" />
            Warmup set
          </label>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" type="button" onClick={() => setAddSetModal(false)}>Cancel</Button>
            <Button type="submit" loading={addSetMutation.isPending}>Add set</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function WorkoutDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const units = useUnits();

  const [addExModal, setAddExModal] = useState(false);
  const [exName, setExName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState('');
  const [exType, setExType] = useState<ExerciseType>('STRENGTH');

  const { data: session, isLoading } = useQuery({
    queryKey: ['workout', id],
    queryFn: () => workoutsApi.get(id!),
    enabled: !!id,
  });

  const addExMutation = useMutation({
    mutationFn: () =>
      workoutsApi.addExercise(id!, {
        exerciseName: exName,
        muscleGroup: muscleGroup || undefined,
        exerciseType: exType,
        orderIndex: session?.exerciseLogs.length ?? 0,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout', id] });
      toast.success('Exercise added');
      setAddExModal(false);
      setExName(''); setMuscleGroup(''); setExType('STRENGTH');
    },
    onError: () => toast.error('Failed to add exercise'),
  });

  const endSessionMutation = useMutation({
    mutationFn: () => workoutsApi.update(id!, { endedAt: new Date().toISOString() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['workout', id] });
      toast.success('Session finished!');
    },
  });

  const deleteSessionMutation = useMutation({
    mutationFn: () => workoutsApi.delete(id!),
    onSuccess: () => { navigate('/workouts'); toast.success('Session deleted'); },
  });

  if (isLoading) return <div className="p-6 text-muted">Loading...</div>;
  if (!session) return <div className="p-6 text-muted">Session not found</div>;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <button onClick={() => navigate('/workouts')} className="text-sm text-muted hover:text-ink mb-1">
            ← Back
          </button>
          <h1 className="text-2xl font-extrabold text-ink">{session.name}</h1>
          <p className="text-sm text-muted mt-1">
            {format(new Date(session.startedAt), 'EEEE, MMM d · h:mm a')}
            {session.endedAt && ` – ${format(new Date(session.endedAt), 'h:mm a')}`}
          </p>
          {!session.endedAt && (
            <p className="text-xs text-accent-violet mt-1 flex items-center gap-1">
              <Lightbulb className="w-3.5 h-3.5" /> Click any weight or reps cell to edit it inline
            </p>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          {!session.endedAt && (
            <Button variant="secondary" size="sm" onClick={() => endSessionMutation.mutate()}>
              Finish
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => deleteSessionMutation.mutate()}>
            Delete
          </Button>
        </div>
      </div>

      {/* Exercise cards — each manages its own state and mutations */}
      {session.exerciseLogs.map((log: ExerciseLog) => (
        <ExerciseCard key={log.id} log={log} sessionId={id!} units={units} planDifficulty={session.plan?.difficulty} />
      ))}

      <Button variant="secondary" className="w-full" onClick={() => setAddExModal(true)}>
        + Add exercise
      </Button>

      {/* Add exercise modal */}
      <Modal open={addExModal} onClose={() => setAddExModal(false)} title="Add exercise">
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); addExMutation.mutate(); }} className="space-y-4">
          <Input
            label="Exercise name"
            value={exName}
            onChange={(e) => {
              const val = e.target.value;
              setExName(val);
              // Pre-select Cardio when the typed name matches a known cardio
              // catalog entry (e.g. "Running") — the user can still override.
              if (isCardioExercise(val)) setExType('CARDIO');
            }}
            placeholder="Bench Press"
            required
            autoFocus
          />
          <div className="flex items-center gap-1 text-xs">
            {(['STRENGTH', 'CARDIO'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setExType(t);
                  if (t === 'CARDIO' && !muscleGroup) setMuscleGroup('Cardio');
                }}
                className={`px-2.5 py-1 rounded-full border transition-colors ${
                  exType === t
                    ? 'bg-accent-violet/15 border-accent-violet text-accent-violet font-medium'
                    : 'border-line text-muted hover:text-ink'
                }`}
              >
                {t === 'STRENGTH' ? 'Strength' : 'Cardio'}
              </button>
            ))}
          </div>
          <Input label="Muscle group (optional)" value={muscleGroup} onChange={(e) => setMuscleGroup(e.target.value)} placeholder="Chest" />
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" type="button" onClick={() => setAddExModal(false)}>Cancel</Button>
            <Button type="submit" loading={addExMutation.isPending}>Add</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
