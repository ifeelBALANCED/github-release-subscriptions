BEGIN;

-- Replace the blanket unique index with a partial one so that a user can
-- re-subscribe after cancelling (only ONE active subscription per email/repo).
DROP INDEX IF EXISTS subscriptions_repository_email_unique;

CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_repository_email_active_unique
  ON subscriptions (repository_id, email)
  WHERE status = 'active';

-- Index for GET /v1/subscriptions?email=... lookups
CREATE INDEX IF NOT EXISTS subscriptions_email_active
  ON subscriptions (email)
  WHERE status = 'active';

COMMIT;
