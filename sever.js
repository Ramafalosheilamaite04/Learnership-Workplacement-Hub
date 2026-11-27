const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// =========================================================
// INITIALIZE SQLITE DATABASE & TABLES
// =========================================================
const db = new sqlite3.Database('./iconnect.db', (err) => {
  if (err) {
    console.error('Database connection error:', err.message);
  } else {
    console.log('Connected to SQLite database (iconnect.db)');
  }
});

db.serialize(() => {
  // 1. Companies Table (Host & Placement)
  db.run(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('Host', 'Placement')),
      province TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      payment_status TEXT DEFAULT 'Unpaid',
      payment_ref TEXT DEFAULT 'None',
      is_active INTEGER DEFAULT 0,
      learners_placed INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 2. Payments History Table (R200 Membership & R500 Learner Fees)
  db.run(`
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      txn_ref TEXT UNIQUE NOT NULL,
      purpose TEXT NOT NULL,
      method TEXT NOT NULL,
      amount REAL NOT NULL,
      learner_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'Pending Verification',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (company_id) REFERENCES companies(id)
    )
  `);

  // 3. Learner Requests & Workplace Seats Table
  db.run(`
    CREATE TABLE IF NOT EXISTS listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      company_name TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      count INTEGER NOT NULL,
      status TEXT DEFAULT 'Open',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (company_id) REFERENCES companies(id)
    )
  `);
});

// =========================================================
// API ROUTES: AUTHENTICATION
// =========================================================

// Register a new Host or Placement Company
app.post('/api/register', async (req, res) => {
  const { name, type, province, email, password } = req.body;
  if (!name || !type || !province || !email || !password) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = `INSERT INTO companies (name, type, province, email, password) VALUES (?, ?, ?, ?, ?)`;

    db.run(sql, [name, type, province, email.toLowerCase(), hashedPassword], function (err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(409).json({ error: 'A company with this email is already registered.' });
        }
        return res.status(500).json({ error: err.message });
      }

      res.status(201).json({
        message: 'Company registered successfully.',
        company: {
          id: this.lastID,
          name,
          type,
          province,
          email: email.toLowerCase(),
          payment_status: 'Unpaid',
          payment_ref: 'None',
          is_active: 0,
          learners_placed: 0
        }
      });
    });
  } catch (error) {
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

// Company Login
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  db.get(`SELECT * FROM companies WHERE email = ?`, [email.toLowerCase()], async (err, company) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!company) return res.status(401).json({ error: 'Invalid email or password.' });

    const isMatch = await bcrypt.compare(password, company.password);
    if (!isMatch) return res.status(401).json({ error: 'Invalid email or password.' });

    delete company.password;
    res.json({ message: 'Login successful.', company });
  });
});

// Get Latest Company Profile (Syncs payment/activation status)
app.get('/api/company/:id', (req, res) => {
  db.get(`SELECT id, name, type, province, email, payment_status, payment_ref, is_active, learners_placed FROM companies WHERE id = ?`, [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Company not found.' });
    res.json(row);
  });
});

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body;
  if (email.toLowerCase() === 'admin@iconnect.co.za' && password === 'admin123') {
    return res.json({ message: 'Admin authenticated.', isAdmin: true });
  }
  res.status(401).json({ error: 'Invalid administrator credentials.' });
});

// =========================================================
// API ROUTES: PAYMENTS & ADMIN VERIFICATION
// =========================================================

// Process R200 Membership or R500 Learner Placement Payment
app.post('/api/payments', (req, res) => {
  const { companyId, purpose, method, learnerCount } = req.body;
  if (!companyId || !purpose || !method) {
    return res.status(400).json({ error: 'Missing payment details.' });
  }

  const count = purpose === 'placement' ? Math.max(1, parseInt(learnerCount, 10) || 1) : 0;
  const amount = purpose === 'membership' ? 200 : count * 500;
  const txnRef = 'TXN-' + Math.floor(100000 + Math.random() * 900000);
  const refSummary = `${txnRef} (${method} - R${amount})`;

  db.run(
    `INSERT INTO payments (company_id, txn_ref, purpose, method, amount, learner_count) VALUES (?, ?, ?, ?, ?, ?)`,
    [companyId, txnRef, purpose, method, amount, count],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });

      if (purpose === 'membership') {
        db.run(
          `UPDATE companies SET payment_status = 'Pending Verification', payment_ref = ? WHERE id = ?`,
          [refSummary, companyId],
          (updateErr) => {
            if (updateErr) return res.status(500).json({ error: updateErr.message });
            res.json({ message: `R200 membership payment submitted (${txnRef}). Awaiting Admin verification.`, txnRef });
          }
        );
      } else {
        db.run(
          `UPDATE companies SET learners_placed = learners_placed + ?, payment_ref = ? WHERE id = ?`,
          [count, refSummary, companyId],
          (updateErr) => {
            if (updateErr) return res.status(500).json({ error: updateErr.message });
            res.json({ message: `Paid R${amount} for ${count} learner(s) (${txnRef}).`, txnRef });
          }
        );
      }
    }
  );
});

// Admin: Get All Registered Companies
app.get('/api/admin/companies', (req, res) => {
  db.all(
    `SELECT id, name, type, province, email, payment_status, payment_ref, is_active, learners_placed, created_at FROM companies ORDER BY id DESC`,
    [],
    (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json(rows);
    }
  );
});

// Admin: Verify Payment & Activate Account
app.put('/api/admin/verify/:id', (req, res) => {
  const companyId = req.params.id;
  db.run(
    `UPDATE companies SET payment_status = 'Paid', is_active = 1 WHERE id = ?`,
    [companyId],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      db.run(`UPDATE payments SET status = 'Verified' WHERE company_id = ?`, [companyId]);
      res.json({ message: 'Company payment verified and account activated.' });
    }
  );
});

// =========================================================
// API ROUTES: HOST & PLACEMENT LISTINGS
// =========================================================

// Get All Listings
app.get('/api/listings', (req, res) => {
  db.all(`SELECT * FROM listings ORDER BY id DESC`, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Create New Host Request or Placement Seat Offer
app.post('/api/listings', (req, res) => {
  const { companyId, companyName, type, title, count } = req.body;
  if (!companyId || !title || !count) {
    return res.status(400).json({ error: 'All fields are required.' });
  }

  db.run(
    `INSERT INTO listings (company_id, company_name, type, title, count) VALUES (?, ?, ?, ?, ?)`,
    [companyId, companyName, type, title, count],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json({ id: this.lastID, message: 'Listing saved to database.' });
    }
  );
});

// Start Server
app.listen(PORT, () => {
  console.log(`iConnect server running at http://localhost:${PORT}`);
});