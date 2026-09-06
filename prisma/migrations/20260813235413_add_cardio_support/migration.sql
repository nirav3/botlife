-- CreateEnum
CREATE TYPE "ExerciseType" AS ENUM ('STRENGTH', 'CARDIO');

-- AlterTable
ALTER TABLE "exercise_catalog" ADD COLUMN     "exerciseType" "ExerciseType" NOT NULL DEFAULT 'STRENGTH',
ALTER COLUMN "movementPattern" DROP NOT NULL,
ALTER COLUMN "equipment" DROP NOT NULL,
ALTER COLUMN "loadConvention" DROP NOT NULL;

-- AlterTable
ALTER TABLE "exercise_logs" ADD COLUMN     "exerciseType" "ExerciseType" NOT NULL DEFAULT 'STRENGTH';

-- AlterTable
ALTER TABLE "exercise_sets" ADD COLUMN     "distanceMeters" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "plan_exercises" ADD COLUMN     "exerciseType" "ExerciseType" NOT NULL DEFAULT 'STRENGTH';

-- AlterTable
ALTER TABLE "plan_sets" ADD COLUMN     "targetDistanceMeters" DOUBLE PRECISION,
ADD COLUMN     "targetDurationSecs" INTEGER,
ALTER COLUMN "targetReps" DROP NOT NULL;
