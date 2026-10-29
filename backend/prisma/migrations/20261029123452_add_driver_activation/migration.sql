-- AlterTable
ALTER TABLE "drivers" ADD COLUMN     "is_active" BOOLEAN NOT NULL DEFAULT true;

-- CreateIndex
CREATE INDEX "drivers_organization_id_is_active_status_idx" ON "drivers"("organization_id", "is_active", "status");
