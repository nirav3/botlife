import type { ExerciseMedia } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { getExerciseCatalogEntry } from './exerciseCatalog.service';

/**
 * ExerciseMedia is keyed by the *dataset's* exercise names (all ~1,300 of
 * them — see scripts/fetchExerciseMedia.ts), which skew toward long,
 * equipment-qualified phrasing ("barbell bench press", "dumbbell romanian
 * deadlift") rather than BodLife's shorter canonical names. So a lookup
 * here tries several candidates, in order: the name as typed/logged, then
 * — if ExerciseCatalog knows this exercise — its canonical name, then
 * every one of its aliases (this is where most of the real hits come
 * from: e.g. "Deadlift"'s alias "Barbell Deadlift" matches the dataset
 * verbatim even though the bare canonical name doesn't). First hit wins;
 * exhausting every candidate with no match isn't an error, it just means
 * this exercise has no demo media, same as one ExerciseCatalog itself
 * doesn't know about.
 */
function normalize(name: string): string {
  return name.trim().toLowerCase();
}

export async function getExerciseMedia(exerciseName: string): Promise<ExerciseMedia | null> {
  const candidates = new Set<string>([normalize(exerciseName)]);

  const catalogEntry = getExerciseCatalogEntry(exerciseName);
  if (catalogEntry) {
    candidates.add(normalize(catalogEntry.name));
    for (const alias of catalogEntry.aliases) candidates.add(normalize(alias));
  }

  for (const candidate of candidates) {
    const row = await prisma.exerciseMedia.findUnique({ where: { exerciseName: candidate } });
    if (row) return row;
  }
  return null;
}
