CREATE TYPE "route_plan_status" AS ENUM ('proposed', 'approved', 'rejected');

CREATE TABLE "route_plans" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "status" "route_plan_status" NOT NULL DEFAULT 'proposed',
    "routing_source" VARCHAR(80) NOT NULL,
    "optimizer_version" VARCHAR(80) NOT NULL,
    "total_distance_km" DECIMAL(10,2) NOT NULL,
    "total_duration_minutes" INTEGER NOT NULL,
    "computation_time_ms" INTEGER NOT NULL,
    "deadline_violation_count" INTEGER NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "route_plans_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "route_stops" (
    "id" UUID NOT NULL,
    "route_plan_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "label" VARCHAR(240) NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "eta_minutes" INTEGER NOT NULL,
    "deadline_at" TIMESTAMPTZ(3),
    CONSTRAINT "route_stops_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "route_plans_id_version_key" ON "route_plans"("id", "version");
CREATE INDEX "route_plans_organization_id_driver_id_created_at_idx" ON "route_plans"("organization_id", "driver_id", "created_at" DESC);
CREATE INDEX "route_plans_organization_id_status_created_at_idx" ON "route_plans"("organization_id", "status", "created_at" DESC);
CREATE UNIQUE INDEX "route_stops_route_plan_id_sequence_key" ON "route_stops"("route_plan_id", "sequence");
CREATE INDEX "route_stops_order_id_idx" ON "route_stops"("order_id");

ALTER TABLE "route_plans" ADD CONSTRAINT "route_plans_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "route_plans" ADD CONSTRAINT "route_plans_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "route_plans" ADD CONSTRAINT "route_plans_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "route_plans" ADD CONSTRAINT "route_plans_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_route_plan_id_fkey" FOREIGN KEY ("route_plan_id") REFERENCES "route_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
