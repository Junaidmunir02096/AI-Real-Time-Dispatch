CREATE TYPE "automation_mode" AS ENUM ('disabled', 'recommend', 'auto');
CREATE TYPE "automation_workflow_key" AS ENUM ('new_order_dispatch_recommendation', 'safe_automatic_order_assignment', 'delay_risk_monitoring', 'offline_driver_detection', 'recovery_recommendation', 'daily_operational_summary');
CREATE TYPE "automation_run_status" AS ENUM ('queued', 'running', 'succeeded', 'failed', 'dead_letter', 'skipped', 'paused');

CREATE TABLE "automation_policies" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workflow" "automation_workflow_key" NOT NULL,
    "mode" "automation_mode" NOT NULL DEFAULT 'disabled',
    "is_paused" BOOLEAN NOT NULL DEFAULT false,
    "max_retries" INTEGER NOT NULL DEFAULT 3,
    "updated_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "automation_policies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "automation_runs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "workflow" "automation_workflow_key" NOT NULL,
    "event_key" VARCHAR(240) NOT NULL,
    "mode" "automation_mode" NOT NULL,
    "status" "automation_run_status" NOT NULL DEFAULT 'queued',
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "max_retries" INTEGER NOT NULL DEFAULT 3,
    "trigger_reason" VARCHAR(1000) NOT NULL,
    "result" JSONB,
    "error_message" VARCHAR(1000),
    "started_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "automation_runs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "automation_policies_organization_id_workflow_key" ON "automation_policies"("organization_id", "workflow");
CREATE INDEX "automation_policies_organization_id_mode_is_paused_idx" ON "automation_policies"("organization_id", "mode", "is_paused");
CREATE UNIQUE INDEX "automation_runs_organization_id_workflow_event_key_key" ON "automation_runs"("organization_id", "workflow", "event_key");
CREATE INDEX "automation_runs_organization_id_created_at_idx" ON "automation_runs"("organization_id", "created_at" DESC);
CREATE INDEX "automation_runs_organization_id_workflow_status_created_at_idx" ON "automation_runs"("organization_id", "workflow", "status", "created_at" DESC);

ALTER TABLE "automation_policies" ADD CONSTRAINT "automation_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "automation_policies" ADD CONSTRAINT "automation_policies_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "automation_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;
