export const NATIVE_SYNC_SCHEMA = `
CREATE TABLE IF NOT EXISTS media_tickets (
 token_hash TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 episode_id TEXT NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS media_tickets_expiry ON media_tickets(expires_at);
CREATE INDEX IF NOT EXISTS media_tickets_user ON media_tickets(user_id);
`;
