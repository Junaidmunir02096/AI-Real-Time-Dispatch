-- Email is the single-organization MVP login identifier.
ALTER TABLE "users"
ADD CONSTRAINT "users_email_normalized" CHECK ("email" = LOWER("email"));

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
