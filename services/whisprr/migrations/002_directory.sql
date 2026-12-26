-- What people choose to show about themselves. Kept here, not in Matrix, so that privacy settings can apply.
CREATE TABLE profiles (
  account_id uuid PRIMARY KEY REFERENCES accounts ON DELETE CASCADE,
  display_name text,
  bio text NOT NULL DEFAULT '',
  photo_id uuid,
  photo bytea -- small JPEG. Moves to object storage together with attachments (EP-11).
);

-- Each name once, in lowercase. A given-up name stays held for a while (BR-04).
CREATE TABLE usernames (
  name text PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts ON DELETE CASCADE,
  chosen_at timestamptz NOT NULL,
  released_at timestamptz
);
CREATE UNIQUE INDEX ON usernames (account_id) WHERE released_at IS NULL;

-- Simple counters for hourly limits.
CREATE TABLE limits (
  name text NOT NULL,
  hour timestamptz NOT NULL,
  used int NOT NULL,
  PRIMARY KEY (name, hour)
);
