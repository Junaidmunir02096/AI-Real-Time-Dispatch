-- AlterEnum
ALTER TYPE "order_status" ADD VALUE 'failed';
ALTER TYPE "delivery_event_type" ADD VALUE 'delivery_failed';
ALTER TYPE "delivery_event_type" ADD VALUE 'delivery_retry_scheduled';

-- CreateEnum
CREATE TYPE "delivery_failure_reason" AS ENUM ('recipient_unavailable', 'incorrect_address', 'customer_refused', 'other');

-- CreateTable
CREATE TABLE "delivery_proofs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "submitted_by_user_id" UUID NOT NULL,
    "recipient_name" VARCHAR(160) NOT NULL,
    "completed_at" TIMESTAMPTZ(3) NOT NULL,
    "notes" VARCHAR(1000),
    "photo_storage_key" VARCHAR(255),
    "photo_content_type" VARCHAR(80),
    "photo_size_bytes" INTEGER,
    "signature_storage_key" VARCHAR(255),
    "signature_content_type" VARCHAR(80),
    "signature_size_bytes" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "delivery_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_exceptions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "reported_by_user_id" UUID NOT NULL,
    "reason" "delivery_failure_reason" NOT NULL,
    "notes" VARCHAR(1000),
    "retry_scheduled_at" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "delivery_exceptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_proofs_order_id_key" ON "delivery_proofs"("order_id");
CREATE UNIQUE INDEX "delivery_proofs_assignment_id_key" ON "delivery_proofs"("assignment_id");
CREATE INDEX "delivery_proofs_organization_id_created_at_idx" ON "delivery_proofs"("organization_id", "created_at" DESC);
CREATE INDEX "delivery_exceptions_order_id_created_at_idx" ON "delivery_exceptions"("order_id", "created_at" DESC);
CREATE INDEX "delivery_exceptions_organization_id_created_at_idx" ON "delivery_exceptions"("organization_id", "created_at" DESC);

ALTER TABLE "delivery_proofs" ADD CONSTRAINT "delivery_proofs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delivery_proofs" ADD CONSTRAINT "delivery_proofs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_proofs" ADD CONSTRAINT "delivery_proofs_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_proofs" ADD CONSTRAINT "delivery_proofs_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "delivery_exceptions" ADD CONSTRAINT "delivery_exceptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delivery_exceptions" ADD CONSTRAINT "delivery_exceptions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_exceptions" ADD CONSTRAINT "delivery_exceptions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "delivery_exceptions" ADD CONSTRAINT "delivery_exceptions_reported_by_user_id_fkey" FOREIGN KEY ("reported_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
