CREATE TYPE "incident_type" AS ENUM ('stale_gps', 'driver_offline', 'deadline_risk', 'assignment_rejected', 'excessive_workload', 'repeated_failures', 'routing_unavailable', 'assignment_conflict');
CREATE TYPE "incident_severity" AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE "incident_status" AS ENUM ('open', 'acknowledged', 'resolved', 'dismissed');
CREATE TYPE "recovery_action_type" AS ENUM ('wait_monitor', 'contact_driver', 'reassign_unpicked', 'prioritize_urgent', 'recalculate_route', 'escalate_dispatcher');
CREATE TYPE "recovery_decision_status" AS ENUM ('proposed', 'approved', 'rejected');

CREATE TABLE "operational_incidents" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "driver_id" UUID,
    "order_id" UUID,
    "type" "incident_type" NOT NULL,
    "severity" "incident_severity" NOT NULL,
    "status" "incident_status" NOT NULL DEFAULT 'open',
    "fingerprint" VARCHAR(240) NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "explanation" VARCHAR(1000) NOT NULL,
    "impact_estimate" VARCHAR(500),
    "detected_at" TIMESTAMPTZ(3) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL,
    "cooldown_until" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "resolved_by_user_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "operational_incidents_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "recovery_recommendations" (
    "id" UUID NOT NULL,
    "incident_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "action" "recovery_action_type" NOT NULL,
    "status" "recovery_decision_status" NOT NULL DEFAULT 'proposed',
    "reason" VARCHAR(1000) NOT NULL,
    "estimated_impact" VARCHAR(500),
    "requires_approval" BOOLEAN NOT NULL DEFAULT true,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "recovery_recommendations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "operational_incidents_organization_id_fingerprint_status_key" ON "operational_incidents"("organization_id", "fingerprint", "status");
CREATE INDEX "operational_incidents_organization_id_status_severity_last_seen_at_idx" ON "operational_incidents"("organization_id", "status", "severity", "last_seen_at" DESC);
CREATE INDEX "operational_incidents_driver_id_status_idx" ON "operational_incidents"("driver_id", "status");
CREATE INDEX "operational_incidents_order_id_status_idx" ON "operational_incidents"("order_id", "status");
CREATE INDEX "recovery_recommendations_organization_id_status_created_at_idx" ON "recovery_recommendations"("organization_id", "status", "created_at" DESC);
CREATE INDEX "recovery_recommendations_incident_id_created_at_idx" ON "recovery_recommendations"("incident_id", "created_at" DESC);

ALTER TABLE "operational_incidents" ADD CONSTRAINT "operational_incidents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "operational_incidents" ADD CONSTRAINT "operational_incidents_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "operational_incidents" ADD CONSTRAINT "operational_incidents_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "operational_incidents" ADD CONSTRAINT "operational_incidents_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "recovery_recommendations" ADD CONSTRAINT "recovery_recommendations_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "operational_incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recovery_recommendations" ADD CONSTRAINT "recovery_recommendations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recovery_recommendations" ADD CONSTRAINT "recovery_recommendations_decided_by_user_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
