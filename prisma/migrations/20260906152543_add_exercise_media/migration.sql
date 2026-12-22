-- CreateTable
CREATE TABLE "exercise_media" (
    "id" TEXT NOT NULL,
    "exerciseName" TEXT NOT NULL,
    "sourceId" TEXT,
    "imageData" BYTEA,
    "imageMime" TEXT,
    "gifData" BYTEA,
    "gifMime" TEXT,
    "attribution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exercise_media_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exercise_media_exerciseName_key" ON "exercise_media"("exerciseName");
