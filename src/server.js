require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// ── Visits ──────────────────────────────────────────────────────────────────

// GET all visits (most recent first, optional date filter)
app.get('/api/visits', (req, res) => {
  const { date, account } = req.query;
  let query = 'SELECT * FROM visits WHERE 1=1';
  const params = [];
  if (date) { query += ' AND visit_date = ?'; params.push(date); }
  if (account) { query += ' AND account_name LIKE ?'; params.push(`%${account}%`); }
  query += ' ORDER BY visit_date DESC, created_at DESC';
  const visits = db.prepare(query).all(...params);
  res.json(visits);
});

// POST new visit (check-in)
app.post('/api/visits', (req, res) => {
  const { account_name, contact_name, address, visit_date, outcome, notes, next_action, next_action_date } = req.body;
  if (!account_name || !visit_date) {
    return res.status(400).json({ error: 'account_name and visit_date are required' });
  }
  const id = uuidv4();
  db.prepare(`
    INSERT INTO visits (id, account_name, contact_name, address, visit_date, outcome, notes, next_action, next_action_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, account_name, contact_name || null, address || null, visit_date,
         outcome || 'meeting', notes || null, next_action || null, next_action_date || null);
  res.status(201).json({ id, message: 'Visit logged' });
});

// PATCH update visit
app.patch('/api/visits/:id', (req, res) => {
  const { outcome, notes, next_action, next_action_date } = req.body;
  db.prepare(`
    UPDATE visits SET outcome=COALESCE(?,outcome), notes=COALESCE(?,notes),
    next_action=COALESCE(?,next_action), next_action_date=COALESCE(?,next_action_date)
    WHERE id=?
  `).run(outcome, notes, next_action, next_action_date, req.params.id);
  res.json({ message: 'Updated' });
});

// DELETE visit
app.delete('/api/visits/:id', (req, res) => {
  db.prepare('DELETE FROM visits WHERE id=?').run(req.params.id);
  res.json({ message: 'Deleted' });
});

// ── Weekly Summary ───────────────────────────────────────────────────────────

app.get('/api/summary/week', (req, res) => {
  // Default to current ISO week
  const today = new Date();
  const dow = today.getDay(); // 0=Sun
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((dow + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fmt = d => d.toISOString().slice(0, 10);
  const from = req.query.from || fmt(monday);
  const to = req.query.to || fmt(sunday);

  const visits = db.prepare(
    'SELECT * FROM visits WHERE visit_date BETWEEN ? AND ? ORDER BY visit_date ASC'
  ).all(from, to);

  const byOutcome = {};
  visits.forEach(v => {
    byOutcome[v.outcome] = (byOutcome[v.outcome] || 0) + 1;
  });

  const followUps = visits.filter(v => v.next_action && v.next_action_date);

  res.json({
    period: { from, to },
    total_visits: visits.length,
    by_outcome: byOutcome,
    follow_ups_due: followUps.map(v => ({
      account: v.account_name,
      action: v.next_action,
      due: v.next_action_date
    })),
    visits
  });
});

// ── Accounts ─────────────────────────────────────────────────────────────────

app.get('/api/accounts', (req, res) => {
  res.json(db.prepare('SELECT * FROM accounts ORDER BY name').all());
});

app.post('/api/accounts', (req, res) => {
  const { name, address, tier } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  const id = uuidv4();
  try {
    db.prepare('INSERT INTO accounts (id, name, address, tier) VALUES (?, ?, ?, ?)').run(id, name, address || null, tier || 'B');
    res.status(201).json({ id });
  } catch (e) {
    if (e.message.includes('UNIQUE')) return res.status(409).json({ error: 'Account already exists' });
    throw e;
  }
});

// ── Health ────────────────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'routelog', ts: new Date().toISOString() });
});

// ── Start ─────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`✅ routelog running on http://localhost:${PORT}`);
});
