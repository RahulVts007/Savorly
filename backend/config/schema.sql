CREATE TABLE IF NOT EXISTS savorly_users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password_hash TEXT NOT NULL,
 preferences JSONB NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS savorly_items (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id UUID NOT NULL REFERENCES savorly_users(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('pantry','recipes','shopping','meals')), data JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS savorly_items_owner ON savorly_items(user_id,kind);
