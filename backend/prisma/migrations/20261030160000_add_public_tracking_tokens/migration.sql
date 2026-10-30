CREATE TABLE "tracking_tokens" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "last_accessed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tracking_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tracking_tokens_order_id_key" ON "tracking_tokens"("order_id");
CREATE UNIQUE INDEX "tracking_tokens_token_hash_key" ON "tracking_tokens"("token_hash");
CREATE INDEX "tracking_tokens_organization_id_expires_at_idx" ON "tracking_tokens"("organization_id", "expires_at");
CREATE INDEX "tracking_tokens_expires_at_idx" ON "tracking_tokens"("expires_at");

ALTER TABLE "tracking_tokens" ADD CONSTRAINT "tracking_tokens_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "tracking_tokens" ADD CONSTRAINT "tracking_tokens_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
