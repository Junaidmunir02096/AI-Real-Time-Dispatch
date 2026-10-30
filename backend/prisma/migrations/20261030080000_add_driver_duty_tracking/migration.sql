ALTER TABLE "drivers"
ADD COLUMN "is_on_duty" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "drivers_organization_id_is_on_duty_status_idx"
ON "drivers"("organization_id", "is_on_duty", "status");
