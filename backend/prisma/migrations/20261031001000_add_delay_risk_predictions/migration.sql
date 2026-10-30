CREATE TABLE "delay_risk_predictions" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "risk_level" VARCHAR(24) NOT NULL,
    "method" VARCHAR(64) NOT NULL,
    "model_version" VARCHAR(64) NOT NULL,
    "prediction_at" TIMESTAMPTZ(3) NOT NULL,
    "deadline_at" TIMESTAMPTZ(3),
    "forecast_delivery_at" TIMESTAMPTZ(3),
    "explanation" VARCHAR(1000) NOT NULL,
    "suggested_action" VARCHAR(500) NOT NULL,
    "acknowledged_at" TIMESTAMPTZ(3),
    "acknowledged_by_user_id" UUID,
    "last_alerted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "delay_risk_predictions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delay_risk_predictions_order_id_key" ON "delay_risk_predictions"("order_id");
CREATE INDEX "delay_risk_predictions_organization_id_risk_level_prediction_at_idx" ON "delay_risk_predictions"("organization_id", "risk_level", "prediction_at" DESC);
CREATE INDEX "delay_risk_predictions_organization_id_acknowledged_at_idx" ON "delay_risk_predictions"("organization_id", "acknowledged_at");

ALTER TABLE "delay_risk_predictions" ADD CONSTRAINT "delay_risk_predictions_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delay_risk_predictions" ADD CONSTRAINT "delay_risk_predictions_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "delay_risk_predictions" ADD CONSTRAINT "delay_risk_predictions_acknowledged_by_user_id_fkey"
  FOREIGN KEY ("acknowledged_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
