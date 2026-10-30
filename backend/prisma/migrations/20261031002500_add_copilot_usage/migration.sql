CREATE TABLE "copilot_usage" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "intent" VARCHAR(60) NOT NULL,
    "model" VARCHAR(120) NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "estimated_cost_usd" DOUBLE PRECISION NOT NULL,
    "latency_ms" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "question_hash" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "copilot_usage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "copilot_usage_organization_id_created_at_idx" ON "copilot_usage"("organization_id", "created_at" DESC);
CREATE INDEX "copilot_usage_user_id_created_at_idx" ON "copilot_usage"("user_id", "created_at" DESC);
ALTER TABLE "copilot_usage" ADD CONSTRAINT "copilot_usage_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "copilot_usage" ADD CONSTRAINT "copilot_usage_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
