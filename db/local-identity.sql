-- Match Neon's user columns for application foreign keys and introspection.
-- The local auth tables are private to this checkout. Never run this on Neon.
CREATE SCHEMA IF NOT EXISTS neon_auth;
CREATE TABLE IF NOT EXISTS neon_auth."user" (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  "emailVerified" boolean NOT NULL,
  image text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  role text,
  banned boolean,
  "banReason" text,
  "banExpires" timestamptz
);

-- Better Auth uses these tables only on the private development cluster.
-- Preserve the original user IDs so existing reports keep their owners.
CREATE UNIQUE INDEX IF NOT EXISTS local_user_email ON neon_auth."user" (lower(email));

CREATE TABLE IF NOT EXISTS neon_auth.account (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  UNIQUE ("providerId", "accountId")
);
CREATE INDEX IF NOT EXISTS local_account_user ON neon_auth.account ("userId");

CREATE TABLE IF NOT EXISTS neon_auth.session (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "userId" uuid NOT NULL REFERENCES neon_auth."user"(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  "expiresAt" timestamptz NOT NULL,
  "ipAddress" text,
  "userAgent" text,
  "impersonatedBy" text,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS local_session_user ON neon_auth.session ("userId");

CREATE TABLE IF NOT EXISTS neon_auth.verification (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier text NOT NULL,
  value text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS local_verification_identifier ON neon_auth.verification (identifier);

-- Keep the two bootstrap addresses available to their fixed IDs even
-- after a demo login is deleted. NOT VALID permits older checkout rows
-- to be renamed by the seed script without assigning them a new identity.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'neon_auth."user"'::regclass
    AND conname = 'reserved_local_email') THEN
    ALTER TABLE neon_auth."user" ADD CONSTRAINT reserved_local_email CHECK (
      (lower(trim(email)) <> 'admin@example.invalid' OR id = '6732ce05-522d-4cc3-a84f-c40e8478fa16') AND
      (lower(trim(email)) <> 'provider@example.invalid' OR id = 'a4850dec-8e67-47fe-a686-cf9037507078')
    ) NOT VALID;
  END IF;
END $$;
