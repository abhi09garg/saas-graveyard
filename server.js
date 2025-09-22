const express = require('express');
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// storage for uploads
const upload = multer({ dest: 'uploads/' });

// simple in-memory SaaS DB for enrichment (seed with common names)
const SAAS_DB = {
  'google workspace': { category: 'productivity', marketplace: 'G Suite' },
  'salesforce': { category: 'crm' },
  'slack': { category: 'communication' },
  'zoom': { category: 'communication' },
  'jira': { category: 'engineering' },
  'notion': { category: 'productivity' },
  'figma': { category: 'design' },
  'aws': { category: 'cloud' }
};

function normalizeVendor(name) {
  if (!name) return '';
  return name.trim().toLowerCase();
}

// heuristic to determine "unused" — this is intentionally simple for MVP
// Expects CSV columns: vendor, cost_per_month, active_users, last_login_date (YYYY-MM-DD)
function analyzeRows(rows) {
  const report = [];
  let totalMonthly = 0;
  let potentialSavings = 0;

  rows.forEach(r => {
    const vendor = normalizeVendor(r.vendor || r.Vendor || r.name || r.Name);
    const cost = parseFloat(r.cost_per_month || r.cost || r.Cost || r['Cost Per Month'] || '0') || 0;
    const activeUsers = parseInt(r.active_users || r.users || r['Active Users'] || '0') || 0;
    const lastLogin = r.last_login_date || r.last_used || r['Last Login'] || '';

    totalMonthly += cost;

    // simple rules for MVP: if activeUsers === 0 OR lastLogin older than 90 days => candidate
    let candidate = false;
    if (activeUsers === 0) candidate = true;
    if (lastLogin) {
      const days = Math.floor((Date.now() - new Date(lastLogin).getTime()) / (1000 * 60 * 60 * 24));
      if (!isNaN(days) && days > 90) candidate = true;
    }

    // enrich
    const enrichment = SAAS_DB[vendor] || {};

    const rec = {
      vendor: vendor || r.vendor || 'unknown',
      cost_per_month: cost,
      active_users: activeUsers,
      last_login_date: lastLogin || 'unknown',
      candidate_for_cut: candidate,
      reason: candidate ? (activeUsers === 0 ? 'zero active users' : 'no login in 90+ days') : 'active',
      enrichment
    };

    if (candidate) potentialSavings += cost;
    report.push(rec);
  });

  return { report, totalMonthly, potentialSavings };
}

app.post('/upload-csv', upload.single('file'), (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'no file uploaded' });

  const rows = [];
  fs.createReadStream(file.path)
    .pipe(csv())
    .on('data', (data) => rows.push(data))
    .on('end', () => {
      // remove file
      fs.unlink(file.path, () => {});
      const result = analyzeRows(rows);
      res.json(result);
    })
    .on('error', (err) => {
      fs.unlink(file.path, () => {});
      res.status(500).json({ error: err.message });
    });
});

app.get('/ping', (req, res) => res.send('ok'));

const PORT = process.env.PORT || 3333;
app.listen(PORT, () => console.log('Server listening on', PORT));
