// Load required modules
const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const multer = require('multer');

const app = express();

// Middleware: allows JSON in requests
app.use(express.json());
app.use(cors());

// ===== BASIC HEALTH CHECK ROUTE =====
app.get('/health', (req, res) => {
  res.json({ status: "OK", message: "Server is running." });
});

// ===== TEMP STORAGE FOLDER =====
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}

// ===== HELPER FUNCTIONS FOR JSON FILES =====
function saveToDataFile(filename, data) {
  fs.writeFileSync(path.join(DATA_DIR, filename), JSON.stringify(data, null, 2));
}

function loadFromDataFile(filename, fallback = []) {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath));
}

// =====================
//  CODEX ENDPOINTS
// =====================

// GET /codex/latest
app.get('/codex/latest', (req, res) => {
  const codexList = loadFromDataFile('codex.json', []);
  const current = codexList.find(c => c.is_current);

  if (!current) {
    return res.status(404).json({ error: "No codex found." });
  }

  res.json(current);
});

// POST /codex
app.post('/codex', (req, res) => {
  const { version, label, content, tags = [], make_current = true } = req.body;

  if (!version || !content) {
    return res.status(400).json({ error: "Version and content are required." });
  }

  let codexList = loadFromDataFile('codex.json', []);

  // If this is the new current version, unset all others
  if (make_current) {
    codexList = codexList.map(c => ({ ...c, is_current: false }));
  }

  const newCodex = {
    id: `codex-${version}`,
    version,
    label: label || "",
    content,
    tags,
    created_at: new Date().toISOString(),
    is_current: make_current
  };

  codexList.push(newCodex);
  saveToDataFile('codex.json', codexList);

  res.status(201).json(newCodex);
});

// =====================
//  PROJECT ENDPOINTS
// =====================

// GET /projects  -> list all projects
app.get('/projects', (req, res) => {
  const projects = loadFromDataFile('projects.json', []);
  res.json({ items: projects });
});

// GET /projects/:id  -> get one project
app.get('/projects/:id', (req, res) => {
  const projects = loadFromDataFile('projects.json', []);
  const project = projects.find(p => p.id === req.params.id);

  if (!project) {
    return res.status(404).json({ error: "Project not found." });
  }

  res.json(project);
});

// POST /projects  -> create or update (upsert)
app.post('/projects', (req, res) => {
  const { id, name, type, status, summary, metadata = {} } = req.body;

  if (!id || !name) {
    return res.status(400).json({ error: "id and name are required." });
  }

  let projects = loadFromDataFile('projects.json', []);
  const existingIndex = projects.findIndex(p => p.id === id);

  const projectData = {
    id,
    name,
    type: type || "world",
    status: status || "in_progress",
    summary: summary || "",
    metadata,
    updated_at: new Date().toISOString()
  };

  if (existingIndex >= 0) {
    projects[existingIndex] = projectData;
  } else {
    projects.push(projectData);
  }

  saveToDataFile('projects.json', projects);
  res.status(201).json(projectData);
});

// =====================
//  SNAPSHOT ENDPOINTS
// =====================

// GET /snapshots  -> list snapshots
app.get('/snapshots', (req, res) => {
  const snapshots = loadFromDataFile('snapshots.json', []);
  res.json({ items: snapshots });
});

// GET /snapshots/:id  -> get one snapshot
app.get('/snapshots/:id', (req, res) => {
  const snapshots = loadFromDataFile('snapshots.json', []);
  const snapshot = snapshots.find(s => s.id === req.params.id);

  if (!snapshot) {
    return res.status(404).json({ error: "Snapshot not found." });
  }

  res.json(snapshot);
});

// POST /snapshots  -> save a new snapshot
app.post('/snapshots', (req, res) => {
  const { id, title, content, tags = [] } = req.body;

  if (!id || !title || !content) {
    return res.status(400).json({ error: "id, title, and content are required." });
  }

  let snapshots = loadFromDataFile('snapshots.json', []);

  const newSnapshot = {
    id,
    title,
    content,
    tags,
    created_at: new Date().toISOString()
  };

  snapshots.push(newSnapshot);
  saveToDataFile('snapshots.json', snapshots);

  res.status(201).json(newSnapshot);
});

// =====================
//  FILE UPLOADS (BASIC)
// =====================

// Folder to store uploaded files
const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR);
}

// Configure multer storage
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOAD_DIR);
  },
  filename: function (req, file, cb) {
    // Keep original name for sanity
    cb(null, file.originalname);
  }
});

const upload = multer({ storage });

// POST /files/upload  -> upload one file
app.post('/files/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded." });
  }

  res.status(201).json({
    filename: req.file.filename,
    path: req.file.path,
    size: req.file.size,
    mimetype: req.file.mimetype
  });
});

// GET /files  -> list uploaded files (basic)
app.get('/files', (req, res) => {
  fs.readdir(UPLOAD_DIR, (err, files) => {
    if (err) {
      return res.status(500).json({ error: "Error reading uploads folder." });
    }
    res.json({ items: files });
  });
});

// ===== START SERVER =====
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`External Brain API listening on port ${PORT}`);
});
