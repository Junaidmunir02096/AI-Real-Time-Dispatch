CREATE TYPE "order_import_status" AS ENUM ('previewed', 'completed', 'rejected');

CREATE TABLE "order_import_jobs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "file_sha256" CHAR(64) NOT NULL,
    "status" "order_import_status" NOT NULL DEFAULT 'previewed',
    "duplicate_policy" VARCHAR(20),
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "invalid_rows" INTEGER NOT NULL DEFAULT 0,
    "duplicate_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "skipped_rows" INTEGER NOT NULL DEFAULT 0,
    "rejected_rows" INTEGER NOT NULL DEFAULT 0,
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "order_import_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "order_import_jobs_counts_nonnegative" CHECK (
      "total_rows" >= 0 AND "valid_rows" >= 0 AND "invalid_rows" >= 0
      AND "duplicate_rows" >= 0 AND "imported_rows" >= 0
      AND "skipped_rows" >= 0 AND "rejected_rows" >= 0
    ),
    CONSTRAINT "order_import_jobs_duplicate_policy_valid" CHECK (
      "duplicate_policy" IS NULL OR "duplicate_policy" IN ('skip', 'abort')
    )
);

ALTER TABLE "orders"
ADD COLUMN "external_reference" VARCHAR(80),
ADD COLUMN "import_job_id" UUID;

CREATE UNIQUE INDEX "orders_organization_id_external_reference_key"
ON "orders"("organization_id", "external_reference");

CREATE INDEX "orders_import_job_id_idx" ON "orders"("import_job_id");
CREATE INDEX "order_import_jobs_organization_id_created_at_idx"
ON "order_import_jobs"("organization_id", "created_at" DESC);
CREATE INDEX "order_import_jobs_organization_id_file_sha256_idx"
ON "order_import_jobs"("organization_id", "file_sha256");

ALTER TABLE "order_import_jobs"
ADD CONSTRAINT "order_import_jobs_organization_id_fkey"
FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_import_jobs"
ADD CONSTRAINT "order_import_jobs_created_by_user_id_fkey"
FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "orders"
ADD CONSTRAINT "orders_import_job_id_fkey"
FOREIGN KEY ("import_job_id") REFERENCES "order_import_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
