ALTER TABLE "users" ADD COLUMN "activePlanId" TEXT;

ALTER TABLE "users"
ADD CONSTRAINT "users_activePlanId_fkey"
FOREIGN KEY ("activePlanId") REFERENCES "workout_plans"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "users_activePlanId_idx" ON "users"("activePlanId");