-- Operators opt individual identities into protection after verifying the
-- account on the target branch. Never grant access based on an email address.
-- Restricting the profile also blocks the cascade from a directory deletion.
CREATE TABLE protected_accounts (
  provider_id uuid PRIMARY KEY REFERENCES providers(id) ON DELETE RESTRICT
);
