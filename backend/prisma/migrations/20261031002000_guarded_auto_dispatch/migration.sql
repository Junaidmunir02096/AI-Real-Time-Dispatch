ALTER TABLE "automation_policies"
  ADD COLUMN "max_pickup_eta_minutes" INTEGER NOT NULL DEFAULT 45,
  ADD COLUMN "max_active_orders" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "location_freshness_seconds" INTEGER NOT NULL DEFAULT 300;

CREATE UNIQUE INDEX "assignments_active_order_unique"
  ON "assignments" ("order_id")
  WHERE "status" IN ('approved', 'active');
