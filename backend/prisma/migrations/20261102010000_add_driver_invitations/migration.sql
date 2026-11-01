-- AlterTable
ALTER TABLE "users" ADD COLUMN "invitation_token_hash" CHAR(64),
ADD COLUMN "invitation_expires_at" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "users_invitation_token_hash_key" ON "users"("invitation_token_hash");
CREATE INDEX "users_invitation_expires_at_idx" ON "users"("invitation_expires_at");
