import type { ExerciseMedia } from '@prisma/client';

jest.mock('../../src/lib/prisma');
import { prisma } from '../../src/lib/prisma';
import { getExerciseMedia } from '../../src/services/exerciseMedia.service';
import { __setExerciseCatalogCacheForTests, __clearExerciseCatalogCacheForTests } from '../../src/services/exerciseCatalog.service';

function row(overrides: Partial<ExerciseMedia>): ExerciseMedia {
  return {
    id: 'media-1',
    exerciseName: 'dumbbell curl',
    sourceId: '0121-abc123',
    imageData: Buffer.from('jpg'),
    imageMime: 'image/jpeg',
    gifData: Buffer.from('gif'),
    gifMime: 'image/gif',
    attribution: '© Gym visual — https://gymvisual.com/',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as ExerciseMedia;
}

afterEach(() => {
  __clearExerciseCatalogCacheForTests();
  jest.clearAllMocks();
});

describe('getExerciseMedia', () => {
  it('positive: matches by the raw normalized exercise name', async () => {
    (prisma.exerciseMedia.findUnique as jest.Mock).mockImplementation(({ where }) =>
      where.exerciseName === 'dumbbell curl' ? row({}) : null
    );

    const media = await getExerciseMedia('Dumbbell Curl');

    expect(media?.exerciseName).toBe('dumbbell curl');
    expect(prisma.exerciseMedia.findUnique).toHaveBeenCalledWith({ where: { exerciseName: 'dumbbell curl' } });
  });

  it("positive: falls back to the catalog's canonical name when the raw name doesn't match", async () => {
    __setExerciseCatalogCacheForTests([
      {
        id: 'catalog-1',
        name: 'Dumbbell Curl',
        aliases: ['DB Curl'],
        muscleGroup: 'Biceps',
        exerciseType: 'STRENGTH',
        bodyRegion: 'UPPER',
        movementPattern: 'ISOLATION',
        equipment: 'DUMBBELL',
        loadConvention: 'PER_SIDE',
        progressionType: 'REPS',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as never,
    ]);
    (prisma.exerciseMedia.findUnique as jest.Mock).mockImplementation(({ where }) =>
      where.exerciseName === 'dumbbell curl' ? row({}) : null
    );

    const media = await getExerciseMedia('DB Curl');

    expect(media?.exerciseName).toBe('dumbbell curl');
    expect(prisma.exerciseMedia.findUnique).toHaveBeenCalledWith({ where: { exerciseName: 'db curl' } });
    expect(prisma.exerciseMedia.findUnique).toHaveBeenCalledWith({ where: { exerciseName: 'dumbbell curl' } });
  });

  it("positive: falls back to one of the catalog's aliases when neither the raw nor canonical name match", async () => {
    __setExerciseCatalogCacheForTests([
      {
        id: 'catalog-2',
        name: 'Deadlift',
        aliases: ['Barbell Deadlift', 'Conventional Deadlift'],
        muscleGroup: 'Hamstrings',
        exerciseType: 'STRENGTH',
        bodyRegion: 'LOWER',
        movementPattern: 'COMPOUND',
        equipment: 'BARBELL',
        loadConvention: 'TOTAL',
        progressionType: 'WEIGHT',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as never,
    ]);
    (prisma.exerciseMedia.findUnique as jest.Mock).mockImplementation(({ where }) =>
      where.exerciseName === 'barbell deadlift' ? row({ exerciseName: 'barbell deadlift' }) : null
    );

    const media = await getExerciseMedia('Deadlift');

    expect(media?.exerciseName).toBe('barbell deadlift');
    expect(prisma.exerciseMedia.findUnique).toHaveBeenCalledWith({ where: { exerciseName: 'barbell deadlift' } });
  });

  it('negative: returns null when neither the raw name nor the canonical name match', async () => {
    (prisma.exerciseMedia.findUnique as jest.Mock).mockResolvedValue(null);

    const media = await getExerciseMedia('Some Custom AI-Generated Exercise');

    expect(media).toBeNull();
  });
});
