-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('admin', 'dispatcher', 'fleet_manager', 'driver');

-- CreateEnum
CREATE TYPE "driver_status" AS ENUM ('available', 'on_trip', 'offline');

-- CreateEnum
CREATE TYPE "order_priority" AS ENUM ('normal', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "order_status" AS ENUM ('unassigned', 'assigned', 'in_transit', 'delivered', 'cancelled');

-- CreateEnum
CREATE TYPE "assignment_status" AS ENUM ('approved', 'active', 'completed', 'cancelled', 'rejected');

-- CreateEnum
CREATE TYPE "delivery_event_type" AS ENUM ('order_created', 'driver_assigned', 'in_transit', 'delivered', 'cancelled', 'status_changed');

-- CreateEnum
CREATE TYPE "dispatch_decision_type" AS ENUM ('recommendation', 'approval', 'rejection', 'override');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "base_city" VARCHAR(160),
    "support_email" VARCHAR(320),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "display_name" VARCHAR(160) NOT NULL,
    "role" "user_role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "password_hash" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drivers" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID,
    "reference_code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "status" "driver_status" NOT NULL DEFAULT 'offline',
    "vehicle_label" VARCHAR(80) NOT NULL,
    "vehicle_type" VARCHAR(120) NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "rating" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_locations" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "label" VARCHAR(240),
    "accuracy_meters" DECIMAL(8,2),
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "driver_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "location_history" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "label" VARCHAR(240),
    "accuracy_meters" DECIMAL(8,2),
    "recorded_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "location_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "reference_code" VARCHAR(40) NOT NULL,
    "customer_name" VARCHAR(160) NOT NULL,
    "pickup_label" VARCHAR(240) NOT NULL,
    "pickup_latitude" DECIMAL(9,6),
    "pickup_longitude" DECIMAL(9,6),
    "dropoff_label" VARCHAR(240) NOT NULL,
    "dropoff_latitude" DECIMAL(9,6),
    "dropoff_longitude" DECIMAL(9,6),
    "priority" "order_priority" NOT NULL DEFAULT 'normal',
    "status" "order_status" NOT NULL DEFAULT 'unassigned',
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "promised_delivery_at" TIMESTAMPTZ(3),
    "estimated_delivery_minutes" INTEGER NOT NULL,
    "cancelled_at" TIMESTAMPTZ(3),
    "cancellation_reason" VARCHAR(500),
    "delivered_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignments" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "driver_id" UUID NOT NULL,
    "dispatch_decision_id" UUID,
    "status" "assignment_status" NOT NULL DEFAULT 'approved',
    "pickup_eta_minutes" INTEGER,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "cancellation_reason" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_events" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "assignment_id" UUID,
    "actor_user_id" UUID,
    "type" "delivery_event_type" NOT NULL,
    "from_status" "order_status",
    "to_status" "order_status",
    "note" VARCHAR(500),
    "metadata" JSONB,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dispatch_decisions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "driver_id" UUID,
    "actor_user_id" UUID,
    "type" "dispatch_decision_type" NOT NULL,
    "score" DECIMAL(5,2),
    "pickup_eta_minutes" INTEGER,
    "policy_version" VARCHAR(80) NOT NULL,
    "reason" VARCHAR(500),
    "factors" JSONB,
    "expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dispatch_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" VARCHAR(128) NOT NULL,
    "request_id" VARCHAR(128),
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "users_organization_id_role_idx" ON "users"("organization_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "users_organization_id_email_key" ON "users"("organization_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_user_id_key" ON "drivers"("user_id");

-- CreateIndex
CREATE INDEX "drivers_organization_id_status_idx" ON "drivers"("organization_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_organization_id_reference_code_key" ON "drivers"("organization_id", "reference_code");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_organization_id_vehicle_label_key" ON "drivers"("organization_id", "vehicle_label");

-- CreateIndex
CREATE UNIQUE INDEX "driver_locations_driver_id_key" ON "driver_locations"("driver_id");

-- CreateIndex
CREATE INDEX "driver_locations_organization_id_recorded_at_idx" ON "driver_locations"("organization_id", "recorded_at");

-- CreateIndex
CREATE INDEX "location_history_driver_id_recorded_at_idx" ON "location_history"("driver_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "location_history_organization_id_recorded_at_idx" ON "location_history"("organization_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "orders_organization_id_status_requested_at_idx" ON "orders"("organization_id", "status", "requested_at" DESC);

-- CreateIndex
CREATE INDEX "orders_organization_id_priority_requested_at_idx" ON "orders"("organization_id", "priority", "requested_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "orders_organization_id_reference_code_key" ON "orders"("organization_id", "reference_code");

-- CreateIndex
CREATE UNIQUE INDEX "assignments_dispatch_decision_id_key" ON "assignments"("dispatch_decision_id");

-- CreateIndex
CREATE INDEX "assignments_organization_id_status_idx" ON "assignments"("organization_id", "status");

-- CreateIndex
CREATE INDEX "assignments_order_id_status_idx" ON "assignments"("order_id", "status");

-- CreateIndex
CREATE INDEX "assignments_driver_id_status_idx" ON "assignments"("driver_id", "status");

-- CreateIndex
CREATE INDEX "delivery_events_order_id_occurred_at_idx" ON "delivery_events"("order_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "delivery_events_organization_id_occurred_at_idx" ON "delivery_events"("organization_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "dispatch_decisions_order_id_created_at_idx" ON "dispatch_decisions"("order_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "dispatch_decisions_driver_id_created_at_idx" ON "dispatch_decisions"("driver_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "dispatch_decisions_organization_id_type_created_at_idx" ON "dispatch_decisions"("organization_id", "type", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_organization_id_created_at_idx" ON "audit_logs"("organization_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_created_at_idx" ON "audit_logs"("entity_type", "entity_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_user_id_created_at_idx" ON "audit_logs"("actor_user_id", "created_at" DESC);

-- Domain integrity constraints not expressible in the Prisma schema.
ALTER TABLE "drivers"
  ADD CONSTRAINT "drivers_capacity_positive" CHECK ("capacity" > 0),
  ADD CONSTRAINT "drivers_rating_range" CHECK ("rating" >= 0 AND "rating" <= 5),
  ADD CONSTRAINT "drivers_version_positive" CHECK ("version" > 0);

ALTER TABLE "driver_locations"
  ADD CONSTRAINT "driver_locations_latitude_range" CHECK ("latitude" >= -90 AND "latitude" <= 90),
  ADD CONSTRAINT "driver_locations_longitude_range" CHECK ("longitude" >= -180 AND "longitude" <= 180),
  ADD CONSTRAINT "driver_locations_accuracy_nonnegative" CHECK ("accuracy_meters" IS NULL OR "accuracy_meters" >= 0);

ALTER TABLE "location_history"
  ADD CONSTRAINT "location_history_latitude_range" CHECK ("latitude" >= -90 AND "latitude" <= 90),
  ADD CONSTRAINT "location_history_longitude_range" CHECK ("longitude" >= -180 AND "longitude" <= 180),
  ADD CONSTRAINT "location_history_accuracy_nonnegative" CHECK ("accuracy_meters" IS NULL OR "accuracy_meters" >= 0);

ALTER TABLE "orders"
  ADD CONSTRAINT "orders_pickup_coordinates_complete" CHECK (("pickup_latitude" IS NULL AND "pickup_longitude" IS NULL) OR ("pickup_latitude" IS NOT NULL AND "pickup_longitude" IS NOT NULL)),
  ADD CONSTRAINT "orders_pickup_latitude_range" CHECK ("pickup_latitude" IS NULL OR ("pickup_latitude" >= -90 AND "pickup_latitude" <= 90)),
  ADD CONSTRAINT "orders_pickup_longitude_range" CHECK ("pickup_longitude" IS NULL OR ("pickup_longitude" >= -180 AND "pickup_longitude" <= 180)),
  ADD CONSTRAINT "orders_dropoff_coordinates_complete" CHECK (("dropoff_latitude" IS NULL AND "dropoff_longitude" IS NULL) OR ("dropoff_latitude" IS NOT NULL AND "dropoff_longitude" IS NOT NULL)),
  ADD CONSTRAINT "orders_dropoff_latitude_range" CHECK ("dropoff_latitude" IS NULL OR ("dropoff_latitude" >= -90 AND "dropoff_latitude" <= 90)),
  ADD CONSTRAINT "orders_dropoff_longitude_range" CHECK ("dropoff_longitude" IS NULL OR ("dropoff_longitude" >= -180 AND "dropoff_longitude" <= 180)),
  ADD CONSTRAINT "orders_estimated_delivery_nonnegative" CHECK ("estimated_delivery_minutes" >= 0),
  ADD CONSTRAINT "orders_version_positive" CHECK ("version" > 0);

ALTER TABLE "assignments"
  ADD CONSTRAINT "assignments_pickup_eta_nonnegative" CHECK ("pickup_eta_minutes" IS NULL OR "pickup_eta_minutes" >= 0),
  ADD CONSTRAINT "assignments_version_positive" CHECK ("version" > 0);

ALTER TABLE "dispatch_decisions"
  ADD CONSTRAINT "dispatch_decisions_score_range" CHECK ("score" IS NULL OR ("score" >= 0 AND "score" <= 100)),
  ADD CONSTRAINT "dispatch_decisions_pickup_eta_nonnegative" CHECK ("pickup_eta_minutes" IS NULL OR "pickup_eta_minutes" >= 0);

-- PostgreSQL partial indexes protect the active-assignment invariant.
CREATE UNIQUE INDEX "assignments_one_active_per_order_key"
  ON "assignments"("order_id")
  WHERE "status" IN ('approved', 'active');

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_locations" ADD CONSTRAINT "driver_locations_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_history" ADD CONSTRAINT "location_history_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "location_history" ADD CONSTRAINT "location_history_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_dispatch_decision_id_fkey" FOREIGN KEY ("dispatch_decision_id") REFERENCES "dispatch_decisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_events" ADD CONSTRAINT "delivery_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_decisions" ADD CONSTRAINT "dispatch_decisions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_decisions" ADD CONSTRAINT "dispatch_decisions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_decisions" ADD CONSTRAINT "dispatch_decisions_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dispatch_decisions" ADD CONSTRAINT "dispatch_decisions_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
