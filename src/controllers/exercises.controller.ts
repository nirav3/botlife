import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { prisma } from '../lib/prisma';
import { getExerciseMedia } from '../services/exerciseMedia.service';

/**
 * Full exercise catalog — small (~100 rows) and effectively static, so the
 * client fetches it once and caches it client-side (long staleTime) rather
 * than looking up one exercise per request. See exerciseCatalog.service.ts
 * for the equivalent in-memory cache used server-side.
 */
export const getCatalog = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const catalog = await prisma.exerciseCatalog.findMany({ orderBy: { name: 'asc' } });
    res.json({ data: catalog });
  } catch (err) {
    next(err);
  }
};

/**
 * Serves a single exercise's demo GIF or still image as binary, straight
 * from ExerciseMedia (see exerciseMedia.service.ts for the name-matching).
 * Not every exercise has media — that's a 404, not an error, since
 * ExerciseLog/PlanExercise names are free text and were never guaranteed
 * to be in the imported dataset.
 */
export const getExerciseMediaFile = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, kind } = req.params as { name: string; kind: 'image' | 'gif' };
    const media = await getExerciseMedia(name);

    const data = kind === 'gif' ? media?.gifData : media?.imageData;
    const mime = kind === 'gif' ? media?.gifMime : media?.imageMime;
    if (!media || !data || !mime) {
      res.status(404).json({ error: 'No media for this exercise' });
      return;
    }

    res.set('Content-Type', mime);
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.send(Buffer.from(data));
  } catch (err) {
    next(err);
  }
};
