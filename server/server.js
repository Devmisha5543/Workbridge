const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();

app.use(express.json()); //parse req in json form

const JWT_SECRET = process.env.JWT_SECRET || 'workbridge-local-dev-secret';
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}
const JWT_EXPIRES_IN = '7d';

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
    const id = Number(payload.id);
    const role = payload.role;

    if (!Number.isInteger(id) || id <= 0 || (role !== 'client' && role !== 'freelancer')) {
      return res.status(401).json({ error: 'Invalid token payload' });
    }

    req.user = { id, role };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({
        error: `Only ${role} accounts can perform this action`,
      });
    }
    return next();
  };
}

const db = mysql.createPool({ //how the server connects with the db
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'workbridge',
  port: Number(process.env.DB_PORT) || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: ['DATE'],
});

app.get('/api/health', (req, res) => { //get request route
    res.json({ ok: true, message: 'API running'})
});

app.post('/api/register', async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (
    typeof name !== 'string' ||
    !name.trim() ||
    typeof email !== 'string' ||
    !email.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return res.status(400).json({ error: 'name, email, password, and role are required' });
  }

  if (role !== 'client' && role !== 'freelancer') {
    return res.status(400).json({ error: "role must be 'client' or 'freelancer'" });
  }

  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please provide a valid email address' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  if (bcrypt.truncates(password)) {
    return res.status(400).json({ error: 'Password must be 72 bytes or fewer' });
  }

  let conn;
  try {
    const passwordHash = await bcrypt.hash(password, 10);

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [result] = await conn.execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [cleanName, cleanEmail, passwordHash, role]
    );

    const userId = result.insertId;
    const profileTable = role === 'client' ? 'client' : 'freelancer';
    await conn.execute(`INSERT INTO ${profileTable} (user_id) VALUES (?)`, [userId]);

    await conn.commit();

    const user = { id: userId, name: cleanName, email: cleanEmail, role };
    const token = signToken(user);

    return res.status(201).json({
      message: 'Account created',
      token,
      user,
    });
  } catch (err) {
    if (conn) await conn.rollback();

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    console.error('Register error:', err);
    return res.status(500).json({ error: 'Could not create account' });
  } finally {
    if (conn) conn.release();
  }
});

app.post('/api/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    !email.trim() ||
    typeof password !== 'string' ||
    !password
  ) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const cleanEmail = email.trim().toLowerCase();

  try {
    const [rows] = await db.execute(
      'SELECT id, name, email, password_hash, role FROM users WHERE email = ?',
      [cleanEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const row = rows[0];
    const passwordMatches = await bcrypt.compare(password, row.password_hash);

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
    };
    const token = signToken(user);

    return res.status(200).json({
      message: 'Login successful',
      token,
      user,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Could not log in' });
  }
});

app.get('/api/me', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.execute(
      'SELECT id, name, email, role FROM users WHERE id = ?',
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({ user: rows[0] });
  } catch (err) {
    console.error('Fetch current user error:', err);
    return res.status(500).json({ error: 'Could not load current user' });
  }
});

app.get('/api/freelancers', requireAuth, requireRole('client'), async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT u.id, u.name, u.email
       FROM freelancer f
       JOIN users u ON u.id = f.user_id
       ORDER BY u.name ASC`
    );
    return res.json(rows);
  } catch (err) {
    console.error('Fetch freelancers error:', err);
    return res.status(500).json({ error: 'Could not load freelancers' });
  }
});

app.get('/api/projects', requireAuth, async (req, res) => {
  const ownerColumn =
    req.user.role === 'client' ? 'p.client_id' : 'p.freelancer_id';

  try {
    const [rows] = await db.execute(
      `SELECT
         p.id,
         p.title,
         p.description,
         p.status,
         p.created_at,
         p.client_id,
         c_user.name AS client_name,
         p.freelancer_id,
         f_user.name AS freelancer_name
       FROM project p
       JOIN users c_user ON c_user.id = p.client_id
       JOIN users f_user ON f_user.id = p.freelancer_id
       WHERE ${ownerColumn} = ?
       ORDER BY p.created_at DESC, p.id DESC`,
      [req.user.id]
    );

    return res.json(rows);
  } catch (err) {
    console.error('Fetch projects error:', err);
    return res.status(500).json({ error: 'Could not load projects' });
  }
});

app.post('/api/projects', requireAuth, requireRole('client'), async (req, res) => {
  const { title, description, freelancerId } = req.body || {};
  const clientId = req.user.id;

  if (!title || !title.trim() || !freelancerId) {
    return res.status(400).json({
      error: 'title and freelancerId are required',
    });
  }

  const cId = Number(clientId);
  const fId = Number(freelancerId);

  if (!Number.isInteger(fId) || fId <= 0) {
    return res.status(400).json({ error: 'freelancerId must be a valid ID' });
  }

  const cleanTitle = title.trim();
  const cleanDescription = (description || '').trim();

  try {
    const [result] = await db.execute(
      'INSERT INTO project (client_id, freelancer_id, title, description) VALUES (?, ?, ?, ?)',
      [cId, fId, cleanTitle, cleanDescription]
    );

    return res.status(201).json({
      id: result.insertId,
      title: cleanTitle,
      description: cleanDescription,
      client_id: cId,
      freelancer_id: fId,
      status: 'In Progress',
    });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        error: 'clientId must be a registered client and freelancerId must be a registered freelancer',
      });
    }
    console.error('Create project error:', err);
    return res.status(500).json({ error: 'Could not create project' });
  }
});

app.get('/api/projects/:id', requireAuth, async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  try {
    const [projectRows] = await db.execute(
      `SELECT
         p.id,
         p.title,
         p.description,
         p.status,
         p.created_at,
         p.client_id,
         cu.name AS client_name,
         p.freelancer_id,
         fu.name AS freelancer_name
       FROM project p
       JOIN users cu ON cu.id = p.client_id
       JOIN users fu ON fu.id = p.freelancer_id
       WHERE p.id = ?`,
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    const project = projectRows[0];
    if (project.client_id !== req.user.id && project.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this project' });
    }

    const [milestones] = await db.execute(
      `SELECT
         m.id,
         m.project_id,
         m.title,
         m.description,
         m.amount,
         m.due_date,
         m.status,
         m.created_at,
         e.status AS escrow_status,
         e.funded_at,
         e.released_at
       FROM milestone m
       LEFT JOIN escrow_payment e ON e.milestone_id = m.id
       WHERE m.project_id = ?
       ORDER BY m.id ASC`,
      [projectId]
    );

    const [timeEntries] = await db.execute(
      `SELECT id, project_id, freelancer_id, hours, description, work_date, created_at
       FROM time_entry
       WHERE project_id = ?
       ORDER BY work_date DESC, id DESC`,
      [projectId]
    );

    return res.json({
      ...projectRows[0],
      milestones,
      timeEntries,
    });
  } catch (err) {
    console.error('Fetch single project error:', err);
    return res.status(500).json({ error: 'Could not load project' });
  }
});

app.post('/api/projects/:id/milestones', requireAuth, requireRole('client'), async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  const { title, description, amount, dueDate } = req.body || {};

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    amount === undefined ||
    amount === null ||
    amount === ''
  ) {
    return res.status(400).json({ error: 'title and amount are required' });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    return res.status(400).json({ error: 'amount must be a positive number' });
  }

  const cleanAmount = parsedAmount.toFixed(2);
  if (Number(cleanAmount) <= 0 || Number(cleanAmount) > 99999999.99) {
    return res.status(400).json({ error: 'amount must be between 0.01 and 99999999.99' });
  }

  let cleanDueDate = null;
  if (dueDate !== undefined && dueDate !== null && String(dueDate).trim() !== '') {
    const trimmedDate = String(dueDate).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
      return res.status(400).json({ error: 'dueDate must use YYYY-MM-DD format' });
    }
    cleanDueDate = trimmedDate;
  }

  const cleanTitle = title.trim();
  const cleanDescription = typeof description === 'string' ? description.trim() : '';

  try {
    const [projectRows] = await db.execute(
      'SELECT id, client_id FROM project WHERE id = ?',
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (projectRows[0].client_id !== req.user.id) {
      return res.status(403).json({
        error: 'Only the project client can create milestones',
      });
    }
    const [result] = await db.execute(
      'INSERT INTO milestone (project_id, title, description, amount, due_date) VALUES (?, ?, ?, ?, ?)',
      [projectId, cleanTitle, cleanDescription, cleanAmount, cleanDueDate]
    );

    return res.status(201).json({
      id: result.insertId,
      project_id: projectId,
      title: cleanTitle,
      description: cleanDescription,
      amount: cleanAmount,
      due_date: cleanDueDate,
      status: 'Pending',
    });
  } catch (err) {
    if (err.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(404).json({ error: 'Project not found' });
    }
    if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
      return res.status(400).json({ error: 'dueDate is not a valid calendar date' });
    }
    console.error('Create milestone error:', err);
    return res.status(500).json({ error: 'Could not create milestone' });
  }
});

app.post('/api/milestones/:id/fund', requireAuth, requireRole('client'), async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [milestoneRows] = await conn.execute(
  `SELECT m.id, m.project_id, m.amount, m.status, p.client_id
   FROM milestone m
   JOIN project p ON p.id = m.project_id
   WHERE m.id = ?
   FOR UPDATE`,
  [milestoneId]
);

if (milestoneRows.length === 0) {
  await conn.rollback();
  return res.status(404).json({ error: 'Milestone not found' });
}

const milestone = milestoneRows[0];

if (milestone.client_id !== req.user.id) {
  await conn.rollback();
  return res.status(403).json({
    error: 'Only the project client can fund this milestone',
  });
}

    const [escrowResult] = await conn.execute(
      `INSERT INTO escrow_payment (milestone_id, amount, status, funded_at)
       VALUES (?, ?, 'Funded', NOW())`,
      [milestoneId, milestone.amount]
    );

    await conn.execute(
      "UPDATE milestone SET status = 'Funded' WHERE id = ?",
      [milestoneId]
    );

    await conn.commit();

    return res.status(200).json({
      message: 'Milestone funded',
      milestone_id: milestoneId,
      project_id: milestone.project_id,
      escrow_id: escrowResult.insertId,
      amount: milestone.amount,
      status: 'Funded',
      escrow_status: 'Funded',
    });
  } catch (err) {
    if (conn) await conn.rollback();

    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: 'This milestone has already been funded' });
    }

    console.error('Fund milestone error:', err);
    return res.status(500).json({ error: 'Could not fund milestone' });
  } finally {
    if (conn) conn.release();
  }
});

const uploadDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const allowedExtensions = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.txt',
  '.png',
  '.jpg',
  '.jpeg',
  '.zip',
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedExtensions.has(ext)) {
    return cb(null, true);
  }
  return cb(
    new Error('Unsupported file type. Allowed: pdf, doc, docx, txt, png, jpg, jpeg, zip')
  );
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
});

function removeUploadedFile(file) {
  if (file && file.path) {
    fs.unlink(file.path, () => {});
  }
}

app.post('/api/milestones/:id/submissions', requireAuth, requireRole('freelancer'), (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  upload.single('file')(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File must be 10 MB or smaller' });
      }
      return res.status(400).json({ error: err.message });
    }
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a file' });
    }

    const { notes } = req.body || {};
    const fId = req.user.id;

    if (!Number.isInteger(fId) || fId <= 0) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'A valid freelancerId is required' });
    }

    const cleanNotes = typeof notes === 'string' ? notes.trim() : '';

    let conn;
    try {
      conn = await db.getConnection();
      await conn.beginTransaction();

      const [milestoneRows] = await conn.execute(
        `SELECT m.id, m.project_id, m.status, p.freelancer_id
         FROM milestone m
         JOIN project p ON p.id = m.project_id
         WHERE m.id = ?
         FOR UPDATE`,
        [milestoneId]
      );

      if (milestoneRows.length === 0) {
        await conn.rollback();
        removeUploadedFile(req.file);
        return res.status(404).json({ error: 'Milestone not found' });
      }

      const milestone = milestoneRows[0];

      if (milestone.freelancer_id !== fId) {
        await conn.rollback();
        removeUploadedFile(req.file);
        return res.status(403).json({
          error: 'Only the assigned freelancer can submit work for this milestone',
        });
      }

      if (milestone.status !== 'Funded' && milestone.status !== 'Revision Requested') {
        await conn.rollback();
        removeUploadedFile(req.file);
        return res.status(409).json({
          error: `Cannot submit work while milestone status is '${milestone.status}'`,
        });
      }

      const [result] = await conn.execute(
        `INSERT INTO work_submission
           (milestone_id, freelancer_id, original_name, saved_filename, file_size, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          milestoneId,
          fId,
          req.file.originalname,
          req.file.filename,
          req.file.size,
          cleanNotes || null,
        ]
      );

      await conn.execute(
        "UPDATE milestone SET status = 'Submitted' WHERE id = ?",
        [milestoneId]
      );

      await conn.commit();

      return res.status(201).json({
        message: 'Work submitted',
        submission: {
          id: result.insertId,
          milestone_id: milestoneId,
          freelancer_id: fId,
          original_name: req.file.originalname,
          saved_filename: req.file.filename,
          file_size: req.file.size,
          notes: cleanNotes || null,
        },
        milestone_status: 'Submitted',
      });
    } catch (dbErr) {
      if (conn) await conn.rollback();
      removeUploadedFile(req.file);
      console.error('Submission error:', dbErr);
      return res.status(500).json({ error: 'Could not save submission' });
    } finally {
      if (conn) conn.release();
    }
  });
});

app.post('/api/projects/:id/time-entries', requireAuth, requireRole('freelancer'), async (req, res) => {
  const projectId = Number(req.params.id);

  if (!Number.isInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ error: 'Invalid project ID' });
  }

  const { hours, description, workDate } = req.body || {};
  const fId = req.user.id;

  if (hours === undefined || hours === null || hours === '') {
    return res.status(400).json({ error: 'hours is required' });
  }

  const parsedHours = Number(hours);
  if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
    return res.status(400).json({ error: 'hours must be a positive number' });
  }

  const cleanHours = parsedHours.toFixed(2);
  if (Number(cleanHours) <= 0 || Number(cleanHours) > 999.99) {
    return res.status(400).json({ error: 'hours must be between 0.01 and 999.99' });
  }

  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'description is required' });
  }

  const cleanDescription = description.trim();
  if (cleanDescription.length > 255) {
    return res.status(400).json({ error: 'description must be 255 characters or fewer' });
  }

  const trimmedDate = typeof workDate === 'string' ? workDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)) {
    return res.status(400).json({ error: 'workDate is required in YYYY-MM-DD format' });
  }

  try {
    const [projectRows] = await db.execute(
      'SELECT id, freelancer_id FROM project WHERE id = ?',
      [projectId]
    );

    if (projectRows.length === 0) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (projectRows[0].freelancer_id !== fId) {
      return res.status(403).json({
        error: 'Only the assigned freelancer can log time on this project',
      });
    }

    const [result] = await db.execute(
      `INSERT INTO time_entry (project_id, freelancer_id, hours, description, work_date)
       VALUES (?, ?, ?, ?, ?)`,
      [projectId, fId, cleanHours, cleanDescription, trimmedDate]
    );

    return res.status(201).json({
      id: result.insertId,
      project_id: projectId,
      freelancer_id: fId,
      hours: cleanHours,
      description: cleanDescription,
      work_date: trimmedDate,
    });
  } catch (err) {
    if (err.code === 'ER_TRUNCATED_WRONG_VALUE' || err.code === 'ER_WRONG_VALUE') {
      return res.status(400).json({ error: 'workDate is not a valid calendar date' });
    }
    console.error('Create time entry error:', err);
    return res.status(500).json({ error: 'Could not log time entry' });
  }
});

app.get('/api/milestones/:id/submissions', requireAuth, async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  try {
    const [milestoneRows] = await db.execute(
      `SELECT m.id, p.client_id, p.freelancer_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE m.id = ?`,
     [milestoneId]
    );

    if (milestoneRows.length === 0) {
      return res.status(404).json({ error: 'Milestone not found' });
    }

    const milestone = milestoneRows[0];
      if (
        milestone.client_id !== req.user.id &&
        milestone.freelancer_id !== req.user.id
      ) {
        return res.status(403).json({ error: 'You do not have access to this milestone' });
      }
    

    const [rows] = await db.execute(
      `SELECT
         ws.id,
         ws.milestone_id,
         ws.freelancer_id,
         u.name AS freelancer_name,
         ws.original_name,
         ws.saved_filename,
         ws.file_size,
         ws.notes,
         ws.submitted_at
       FROM work_submission ws
       JOIN users u ON u.id = ws.freelancer_id
       WHERE ws.milestone_id = ?
       ORDER BY ws.submitted_at DESC, ws.id DESC`,
      [milestoneId]
    );

    return res.json(rows);
  } catch (err) {
    console.error('Fetch submissions error:', err);
    return res.status(500).json({ error: 'Could not load submissions' });
  }
});

app.get('/api/milestones/:id/reviews', requireAuth, async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  try {
    const [milestoneRows] = await db.execute(
      `SELECT m.id, p.client_id, p.freelancer_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE m.id = ?`,
      [milestoneId]
    );

    if (milestoneRows.length === 0) {
      return res.status(404).json({ error: 'Milestone not found' });
    }

    const milestone = milestoneRows[0];
    if (
      milestone.client_id !== req.user.id &&
      milestone.freelancer_id !== req.user.id
    ) {
      return res.status(403).json({ error: 'You do not have access to this milestone' });
    }

    const [rows] = await db.execute(
      `SELECT
         r.id,
         r.milestone_id,
         r.client_id,
         u.name AS client_name,
         r.decision,
         r.feedback,
         r.created_at
       FROM review r
       JOIN users u ON u.id = r.client_id
       WHERE r.milestone_id = ?
       ORDER BY r.created_at DESC, r.id DESC`,
      [milestoneId]
    );

    return res.json(rows);
  } catch (err) {
    console.error('Fetch reviews error:', err);
    return res.status(500).json({ error: 'Could not load reviews' });
  }
});

app.post('/api/milestones/:id/reviews', requireAuth, requireRole('client'), async (req, res) => {
  const milestoneId = Number(req.params.id);

  if (!Number.isInteger(milestoneId) || milestoneId <= 0) {
    return res.status(400).json({ error: 'Invalid milestone ID' });
  }

  const { decision, feedback } = req.body || {};
  const cId = req.user.id;

  if (decision !== 'Approved' && decision !== 'Revision Requested') {
    return res.status(400).json({
      error: "decision must be 'Approved' or 'Revision Requested'",
    });
  }

  const cleanFeedback = typeof feedback === 'string' ? feedback.trim() : '';

  if (decision === 'Revision Requested' && !cleanFeedback) {
    return res.status(400).json({
      error: 'feedback is required when requesting a revision',
    });
  }

  let conn;
  try {
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [milestoneRows] = await conn.execute(
      `SELECT m.id, m.project_id, m.status, p.client_id
       FROM milestone m
       JOIN project p ON p.id = m.project_id
       WHERE m.id = ?
       FOR UPDATE`,
      [milestoneId]
    );

    if (milestoneRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ error: 'Milestone not found' });
    }

    const milestone = milestoneRows[0];

    if (milestone.client_id !== cId) {
      await conn.rollback();
      return res.status(403).json({
        error: 'Only the project client can review this milestone',
      });
    }

    if (milestone.status !== 'Submitted') {
      await conn.rollback();
      return res.status(409).json({
        error: `Cannot review milestone while its status is '${milestone.status}'`,
      });
    }

    let escrowStatus = null;

    if (decision === 'Approved') {
      const [escrowRows] = await conn.execute(
        'SELECT id, status FROM escrow_payment WHERE milestone_id = ? FOR UPDATE',
        [milestoneId]
      );

      if (escrowRows.length === 0 || escrowRows[0].status !== 'Funded') {
        await conn.rollback();
        return res.status(409).json({
          error: 'Escrow must be funded before releasing payment',
        });
      }

      escrowStatus = 'Released';
    } else {
      const [escrowRows] = await conn.execute(
        'SELECT status FROM escrow_payment WHERE milestone_id = ?',
        [milestoneId]
      );

      escrowStatus = escrowRows.length > 0 ? escrowRows[0].status : null;
    }

    const [result] = await conn.execute(
      `INSERT INTO review (milestone_id, client_id, decision, feedback)
       VALUES (?, ?, ?, ?)`,
      [milestoneId, cId, decision, cleanFeedback || null]
    );

    await conn.execute(
      'UPDATE milestone SET status = ? WHERE id = ?',
      [decision, milestoneId]
    );

    if (decision === 'Approved') {
      await conn.execute(
        "UPDATE escrow_payment SET status = 'Released', released_at = NOW() WHERE milestone_id = ?",
        [milestoneId]
      );
    }

    await conn.commit();

    return res.status(201).json({
      message:
        decision === 'Approved'
          ? 'Milestone approved and escrow released'
          : 'Revision requested',
      review: {
        id: result.insertId,
        milestone_id: milestoneId,
        client_id: cId,
        decision,
        feedback: cleanFeedback || null,
      },
      milestone_status: decision,
      escrow_status: escrowStatus,
    });
  } catch (err) {
    if (conn) await conn.rollback();
    console.error('Create review error:', err);
    return res.status(500).json({ error: 'Could not submit review' });
  } finally {
    if (conn) conn.release();
  }
});

app.get('/api/submissions/:id/download', requireAuth, async (req, res) => {
  const submissionId = Number(req.params.id);

  if (!Number.isInteger(submissionId) || submissionId <= 0) {
    return res.status(400).json({ error: 'Invalid submission ID' });
  }

  try {
    const [rows] = await db.execute(
      `SELECT ws.id, ws.original_name, ws.saved_filename, p.client_id, p.freelancer_id
       FROM work_submission ws
       JOIN milestone m ON m.id = ws.milestone_id
       JOIN project p ON p.id = m.project_id
       WHERE ws.id = ?`,
      [submissionId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Submission not found' });
    }

    const submission = rows[0];
    if (
      submission.client_id !== req.user.id &&
      submission.freelancer_id !== req.user.id
    ) {
      return res.status(403).json({ error: 'You do not have access to this file' });
    }
    const safeSavedName = path.basename(submission.saved_filename);
    const resolvedUploadDir = path.resolve(uploadDir);
    const filePath = path.resolve(resolvedUploadDir, safeSavedName);

    if (!filePath.startsWith(resolvedUploadDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid file path' });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Uploaded file not found on disk' });
    }

    const downloadName = path.basename(submission.original_name || safeSavedName);

    return res.download(filePath, downloadName, (err) => {
      if (err && !res.headersSent) {
        console.error('Download file error:', err);
        return res.status(err.code === 'ENOENT' ? 404 : 500).json({
          error: 'Could not download file',
        });
      }
    });
  } catch (err) {
    console.error('Fetch submission download error:', err);
    return res.status(500).json({ error: 'Could not download file' });
  }
});

app.listen(3000, () => {
    console.log('Server running okay on 3000');
});
