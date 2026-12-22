import type { ExerciseCatalog } from '@prisma/client';

jest.mock('../../src/lib/gemini');
import { getGeminiClient } from '../../src/lib/gemini';
import { generateWorkoutPlanReply } from '../../src/services/chat.service';
import {
  __setExerciseCatalogCacheForTests,
  __clearExerciseCatalogCacheForTests,
} from '../../src/services/exerciseCatalog.service';

function row(overrides: Partial<ExerciseCatalog>): ExerciseCatalog {
  return {
    id: 'catalog-1',
    name: 'Dumbbell Curl',
    aliases: [],
    muscleGroup: 'Biceps',
    exerciseType: 'STRENGTH',
    bodyRegion: 'UPPER',
    movementPattern: 'ISOLATION',
    equipment: 'DUMBBELL',
    loadConvention: 'PER_SIDE',
    progressionType: 'REPS',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  } as ExerciseCatalog;
}

const messages = [{ role: 'user' as const, text: 'I want to build muscle, 4 days a week.' }];

function mockGeminiReply(json: unknown) {
  const generateContent = jest.fn().mockResolvedValue({ text: JSON.stringify(json) });
  (getGeminiClient as jest.Mock).mockReturnValue({ models: { generateContent } });
  return generateContent;
}

afterEach(() => {
  __clearExerciseCatalogCacheForTests();
  jest.clearAllMocks();
});

describe('generateWorkoutPlanReply: exercise catalog context', () => {
  it("positive: includes the catalog's exercise names, grouped by muscle group, in the system instruction", async () => {
    __setExerciseCatalogCacheForTests([
      row({ id: 'c1', name: 'Dumbbell Curl', muscleGroup: 'Biceps' }),
      row({ id: 'c2', name: 'Barbell Back Squat', muscleGroup: 'Quads', bodyRegion: 'LOWER', progressionType: 'WEIGHT' }),
    ]);
    const generateContent = mockGeminiReply({ status: 'asking', message: 'What equipment do you have?' });

    await generateWorkoutPlanReply(messages, 'METRIC');

    const systemInstruction = generateContent.mock.calls[0][0].config.systemInstruction as string;
    expect(systemInstruction).toContain('Dumbbell Curl');
    expect(systemInstruction).toContain('Barbell Back Squat');
    expect(systemInstruction).toContain('Biceps:');
    expect(systemInstruction).toContain('Quads:');
  });

  it('negative: omits the catalog section entirely when the cache has not loaded (still works)', async () => {
    const generateContent = mockGeminiReply({ status: 'asking', message: 'What equipment do you have?' });

    const reply = await generateWorkoutPlanReply(messages, 'METRIC');

    const systemInstruction = generateContent.mock.calls[0][0].config.systemInstruction as string;
    expect(systemInstruction).not.toContain('known exercise library');
    expect(reply.message).toContain('equipment');
  });

  it('positive: still returns the drafted plan unchanged when the catalog context is present', async () => {
    __setExerciseCatalogCacheForTests([row({ id: 'c1', name: 'Dumbbell Curl', muscleGroup: 'Biceps' })]);
    const plan = {
      name: 'Custom Plan',
      difficulty: 'Intermediate',
      goal: 'Hypertrophy',
      daysPerWeek: 4,
      estimatedMinutes: 60,
      tags: [],
      days: [
        {
          dayNumber: 1,
          label: 'Day 1',
          sessionName: 'Arms',
          exercises: [{ name: 'Dumbbell Curl', muscleGroup: 'Biceps', sets: [{ setNumber: 1, targetReps: '8-12' }] }],
        },
      ],
    };
    mockGeminiReply({ status: 'ready', message: "Here's your plan!", plan });

    const reply = await generateWorkoutPlanReply(messages, 'METRIC');

    expect(reply.plan).toEqual(plan);
  });
});
