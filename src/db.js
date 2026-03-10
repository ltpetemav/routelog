const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = process.env.DB_PATH || './data/routelog.db';
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

const db = new Database(dbPath);

// Enable WAL for performance
db.pragma('journal_mode = WAL');

// Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY,
    account_name TEXT NOT NULL,
    contact_name TEXT,
    address TEXT,
    visit_date TEXT NOT NULL,
    outcome TEXT CHECK(outcome IN ('meeting','voicemail','no_answer','demo','closed','follow_up')) DEFAULT 'meeting',
    notes TEXT,
    next_action TEXT,
    next_action_date TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    address TEXT,
    tier TEXT CHECK(tier IN ('A','B','C')) DEFAULT 'B',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

module.exports = db;
