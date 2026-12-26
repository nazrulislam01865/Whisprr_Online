-- Accounts. The phone number is encrypted; phone_lookup is a keyed code used to find it.
CREATE TABLE accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  matrix_name text NOT NULL UNIQUE,
  phone_lookup bytea NOT NULL UNIQUE,
  phone_encrypted bytea NOT NULL,
  created_at timestamptz NOT NULL
);

-- One waiting SMS code for each number (BR-02).
CREATE TABLE sms_codes (
  phone_lookup bytea PRIMARY KEY,
  code_hash bytea NOT NULL,
  tries int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);
-- Sent codes, kept for a day to enforce limits. Holds keyed codes, not numbers or addresses.
CREATE TABLE sms_sends (
  phone_lookup bytea NOT NULL,
  network_lookup bytea NOT NULL,
  sent_at timestamptz NOT NULL
);
CREATE INDEX ON sms_sends (phone_lookup, sent_at);
CREATE INDEX ON sms_sends (network_lookup, sent_at);
CREATE INDEX ON sms_sends (sent_at);

-- One-time login tickets, tied to the app's own request (ADR-15).
CREATE TABLE login_tickets (
  ticket_hash bytea PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL
);

-- One-time permission for a phone to approve one browser code (ADR-18).
CREATE TABLE browser_approvals (
  secret_hash bytea PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  user_code text NOT NULL,
  stage text NOT NULL CHECK (stage IN ('ticket', 'open', 'signed_in', 'confirmed')),
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON browser_approvals (account_id);

-- A phone may start fresh once, soon after its SMS sign-in (CR-25).
CREATE TABLE sign_ins (
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  device text NOT NULL,
  fresh_until timestamptz NOT NULL,
  fresh_used boolean NOT NULL DEFAULT false,
  PRIMARY KEY (account_id, device)
);

-- Locked copies of old key backups, kept for 30 days (D-28). Only the recovery key opens them.
CREATE TABLE kept_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  backup_version text NOT NULL,
  backup_etag text NOT NULL,
  identity_key text NOT NULL,
  key_id text NOT NULL,
  key_info jsonb NOT NULL,
  locked_secret jsonb NOT NULL,
  locked_keys jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  UNIQUE (account_id, backup_version, backup_etag, key_id)
);

-- Working data of the identity provider used by the login server.
CREATE TABLE oidc_state (
  kind text NOT NULL,
  id text NOT NULL,
  payload jsonb NOT NULL,
  grant_id text,
  uid text,
  consumed_at timestamptz,
  expires_at timestamptz,
  PRIMARY KEY (kind, id)
);
CREATE INDEX ON oidc_state (grant_id);
CREATE INDEX ON oidc_state (kind, uid);
