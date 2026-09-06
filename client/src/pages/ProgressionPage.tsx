import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { format } from 'date-fns';
import { TrendingUp, X } from 'lucide-react';
import { progressionApi } from '@/api/progression';
import { useUnits } from '@/hooks/useUnits';
import { formatProgressionReason, formatCardioProgressionReason, isCardioProgressionSuggestion } from '@/lib/progressionReason';
import { formatDuration } from '@/lib/duration';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { ProgressionSuggestion, CardioProgressionSuggestion, ExerciseHistory, CardioExerciseHistory } from '@/types';

export default function ProgressionPage() {
  const [selectedExercise, setSelectedExercise] = useState<string | null>(null);
  const units = useUnits();

  const { data: overview, isLoading } = useQuery({
    queryKey: ['progression'],
    queryFn: () => progressionApi.all(),
  });

  const { data: history } = useQuery({
    queryKey: ['progression-history', selectedExercise],
    queryFn: () => progressionApi.history(selectedExercise!, 20),
    enabled: !!selectedExercise,
  });

  // The history shape depends on the selected exercise's own type — a
  // cardio entry has distanceMeters, a strength one doesn't.
  const isCardio = !!history?.length && 'distanceMeters' in history[0];
  const cardioHistory = isCardio ? (history as CardioExerciseHistory[]) : undefined;
  const strengthHistory = history && !isCardio ? (history as ExerciseHistory[]) : undefined;

  // Convert stored kg values to display unit for the chart
  const chartData = [...(strengthHistory ?? [])]
    .reverse()
    .map((h) => ({
      date: format(new Date(h.sessionDate), 'MMM d'),
      weight: parseFloat(units.kgToDisplay(h.weightKg).toFixed(units.isImperial ? 0 : 1)),
      reps: h.avgRepsPerSet,
    }));

  if (isLoading) return <div className="p-6 text-muted">Loading...</div>;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-ink flex items-center gap-2">
          <TrendingUp className="w-6 h-6 text-accent-violet" /> Progressive Overload
        </h1>
        <span className="text-xs text-muted bg-surface-2 px-3 py-1 rounded-full">
          Showing weights in {units.weightUnit}
        </span>
      </div>

      {overview?.total === 0 && (
        <div className="text-center py-16 text-muted">
          <TrendingUp className="w-10 h-10 mx-auto mb-3" />
          <p className="font-medium">No workout history yet</p>
          <p className="text-sm mt-1">Log a few workouts and suggestions will appear here</p>
        </div>
      )}

      {/* Ready to progress */}
      {(overview?.ready.length ?? 0) > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-accent-violet flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-accent-violet" />
            Ready to progress ({overview!.ready.length})
          </h2>
          {overview!.ready.map((s) =>
            isCardioProgressionSuggestion(s) ? (
              <CardioSuggestionCard
                key={s.exerciseName}
                suggestion={s}
                units={units}
                onSelect={setSelectedExercise}
                selected={selectedExercise === s.exerciseName}
              />
            ) : (
              <SuggestionCard
                key={s.exerciseName}
                suggestion={s}
                units={units}
                onSelect={setSelectedExercise}
                selected={selectedExercise === s.exerciseName}
              />
            )
          )}
        </div>
      )}

      {/* In progress */}
      {(overview?.inProgress.length ?? 0) > 0 && (
        <div className="space-y-3">
          <h2 className="font-semibold text-muted flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-muted" />
            In progress ({overview!.inProgress.length})
          </h2>
          {overview!.inProgress.map((s) =>
            isCardioProgressionSuggestion(s) ? (
              <CardioSuggestionCard
                key={s.exerciseName}
                suggestion={s}
                units={units}
                onSelect={setSelectedExercise}
                selected={selectedExercise === s.exerciseName}
              />
            ) : (
              <SuggestionCard
                key={s.exerciseName}
                suggestion={s}
                units={units}
                onSelect={setSelectedExercise}
                selected={selectedExercise === s.exerciseName}
              />
            )
          )}
        </div>
      )}

      {/* Cardio history — a compact table (distance/time/pace) rather than a
          chart; cardio's inherent session-to-session variability (route,
          weather, effort) makes a line chart read as noisier than useful. */}
      {selectedExercise && cardioHistory && cardioHistory.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-ink">{selectedExercise} — history</h2>
              <button onClick={() => setSelectedExercise(null)} className="text-xs text-muted hover:text-ink flex items-center gap-1">
                <X className="w-3.5 h-3.5" /> Close
              </button>
            </div>
          </CardHeader>
          <CardBody className="p-0">
            <div className="grid grid-cols-4 text-xs text-muted uppercase tracking-wide px-6 py-2 bg-surface-2 border-b border-line">
              <span>Date</span>
              <span>Distance</span>
              <span>Time</span>
              <span>Pace</span>
            </div>
            {cardioHistory.map((h) => {
              // paceSecPerKm from the API is always km-denominated (canonical,
              // like everything else server-side) — recompute in the user's
              // actual display unit rather than hardcoding "/km".
              const paceSecs = h.durationSecs / units.metersToDisplay(h.distanceMeters);
              return (
                <div key={h.sessionDate} className="grid grid-cols-4 px-6 py-2.5 text-sm border-b last:border-0 border-line">
                  <span className="text-muted">{format(new Date(h.sessionDate), 'MMM d')}</span>
                  <span className="text-ink font-medium">{units.formatDistance(h.distanceMeters)}</span>
                  <span className="text-ink font-medium">{formatDuration(h.durationSecs)}</span>
                  <span className="text-muted">{formatDuration(paceSecs)}/{units.distanceUnit}</span>
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}

      {/* History chart for a selected strength exercise */}
      {selectedExercise && chartData.length > 1 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-ink">
                {selectedExercise} — history ({units.weightUnit})
              </h2>
              <button onClick={() => setSelectedExercise(null)} className="text-xs text-muted hover:text-ink flex items-center gap-1">
                <X className="w-3.5 h-3.5" /> Close
              </button>
            </div>
          </CardHeader>
          <CardBody>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#8e8e93" strokeOpacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#8e8e93' }} />
                <YAxis
                  yAxisId="weight"
                  orientation="left"
                  tick={{ fontSize: 11, fill: '#8e8e93' }}
                  tickFormatter={(v: number) => `${v}${units.weightUnit}`}
                  domain={['auto', 'auto']}
                />
                <YAxis
                  yAxisId="reps"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#8e8e93' }}
                  tickFormatter={(v: number) => `${v}r`}
                />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name === 'weight'
                      ? [`${value} ${units.weightUnit}`, 'Weight']
                      : [`${value} reps`, 'Avg reps/set']
                  }
                />
                <Line yAxisId="weight" type="monotone" dataKey="weight" stroke="#9d7bf0" strokeWidth={2} dot={{ r: 4 }} name="weight" />
                <Line yAxisId="reps" type="monotone" dataKey="reps" stroke="#2fb8c6" strokeWidth={2} dot={{ r: 4 }} strokeDasharray="4 2" name="reps" />
              </LineChart>
            </ResponsiveContainer>
            <div className="flex gap-4 justify-center mt-2 text-xs text-muted">
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-accent-violet inline-block" /> Weight ({units.weightUnit})</span>
              <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-accent-cyan inline-block" /> Avg reps / set</span>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

function SuggestionCard({
  suggestion: s,
  units,
  onSelect,
  selected,
}: {
  suggestion: ProgressionSuggestion;
  units: ReturnType<typeof import('@/hooks/useUnits').useUnits>;
  onSelect: (name: string) => void;
  selected: boolean;
}) {
  // Convert stored kg values to display unit
  const currentDisplay = units.kgToDisplay(s.currentWeightKg);
  const suggestedDisplay = units.kgToDisplay(s.suggestedWeightKg);
  const decimals = units.isImperial ? 0 : 1;

  const reasonDisplay = formatProgressionReason(s.reasonKey, s.reasonParams, units);

  return (
    <Card className={selected ? 'ring-2 ring-accent-violet' : ''}>
      <CardBody className="flex items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-ink">{s.exerciseName}</p>
            <span
              className="text-xs bg-surface-2 text-muted px-2 py-0.5 rounded-full"
              title={
                s.progressionType === 'weight'
                  ? 'This exercise progresses by adding weight — reps stay fixed'
                  : 'This exercise progresses by adding reps — weight stays fixed until a rep ceiling is hit'
              }
            >
              {s.progressionType === 'weight' ? 'Weight progression' : 'Rep progression'}
            </span>
            {s.readyForProgression && (
              <span className="text-xs bg-surface-2 text-accent-violet px-2 py-0.5 rounded-full font-medium">
                Increase now
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5">{reasonDisplay}</p>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div className="text-center">
            <p className="text-xs text-muted">Current</p>
            <p className="text-lg font-bold text-ink">
              {currentDisplay.toFixed(decimals)}
              <span className="text-xs font-normal text-muted ml-0.5">{units.weightUnit}</span>
            </p>
            <p className="text-xs text-muted">{s.currentReps} reps avg</p>
          </div>
          {s.readyForProgression && (
            <>
              <span className="text-accent-violet text-xl">→</span>
              <div className="text-center">
                <p className="text-xs text-muted">Suggested</p>
                <p className="text-lg font-bold text-accent-violet">
                  {suggestedDisplay.toFixed(decimals)}
                  <span className="text-xs font-normal text-muted ml-0.5">{units.weightUnit}</span>
                </p>
                {s.suggestedReps && (
                  <p className="text-xs text-muted">aim {s.suggestedReps}+ reps</p>
                )}
              </div>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => onSelect(s.exerciseName)}>
            {selected ? 'Hide' : 'History'}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}

function CardioSuggestionCard({
  suggestion: s,
  units,
  onSelect,
  selected,
}: {
  suggestion: CardioProgressionSuggestion;
  units: ReturnType<typeof import('@/hooks/useUnits').useUnits>;
  onSelect: (name: string) => void;
  selected: boolean;
}) {
  const reasonDisplay = formatCardioProgressionReason(s.reasonKey, s.reasonParams, units);

  return (
    <Card className={selected ? 'ring-2 ring-accent-violet' : ''}>
      <CardBody className="flex items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="font-semibold text-ink">{s.exerciseName}</p>
            <span
              className="text-xs bg-surface-2 text-muted px-2 py-0.5 rounded-full"
              title={
                s.progressionType === 'distance'
                  ? 'This exercise progresses by going further — pace stays roughly the same'
                  : 'This exercise progresses by getting faster — distance stays fixed'
              }
            >
              {s.progressionType === 'distance' ? 'Distance progression' : 'Pace progression'}
            </span>
            {s.readyForProgression && (
              <span className="text-xs bg-surface-2 text-accent-violet px-2 py-0.5 rounded-full font-medium">
                {s.progressionType === 'distance' ? 'Go further now' : 'Push pace now'}
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5">{reasonDisplay}</p>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div className="text-center">
            <p className="text-xs text-muted">Current</p>
            <p className="text-lg font-bold text-ink">{units.formatDistance(s.currentDistanceMeters)}</p>
            <p className="text-xs text-muted">{formatDuration(s.currentDurationSecs)}</p>
          </div>
          {s.readyForProgression && (
            <>
              <span className="text-accent-violet text-xl">→</span>
              <div className="text-center">
                <p className="text-xs text-muted">Suggested</p>
                <p className="text-lg font-bold text-accent-violet">
                  {s.progressionType === 'distance'
                    ? units.formatDistance(s.suggestedDistanceMeters)
                    : formatDuration(s.suggestedDurationSecs ?? s.currentDurationSecs)}
                </p>
              </div>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => onSelect(s.exerciseName)}>
            {selected ? 'Hide' : 'History'}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
