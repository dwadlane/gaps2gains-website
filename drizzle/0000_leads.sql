CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  company TEXT NOT NULL,
  score INTEGER NOT NULL,
  qualified INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_leads_created_at ON leads(created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS idx_leads_qualified ON leads(qualified,created_at);
